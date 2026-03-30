import Anthropic from '@anthropic-ai/sdk'
import { taskDb } from './task-db'
import type { ClarificationMessage, ClarifyResponse, TaskItem } from '../types'

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
})

const CLARIFICATION_MODEL = 'claude-sonnet-4-20250514'

const SYSTEM_PROMPT = `You are a technical requirements analyst helping to clarify and refine software development tasks. Your job is to:

1. Understand the user's request thoroughly
2. Ask clarifying questions to fill in gaps
3. Extract concrete technical requirements
4. Identify potential files or components that may need modification
5. Estimate task complexity

When analyzing a task:
- Be concise but thorough
- Focus on actionable, specific requirements
- Consider edge cases and error handling
- Think about testing requirements
- Consider dependencies on other systems or components

When you have enough information, provide:
1. A refined task description
2. A list of specific technical requirements (as bullet points)
3. Estimated files/components to modify
4. Complexity estimate (low/medium/high)

Format your final output with these sections clearly labeled.`

/**
 * ClarificationService handles AI-powered task requirement refinement
 */
export class ClarificationService {
  /**
   * Start or continue a clarification conversation
   */
  async clarify(taskId: string, userMessage?: string): Promise<ClarifyResponse> {
    const task = taskDb.getTask(taskId)
    if (!task) {
      throw new Error('Task not found')
    }

    // Get existing conversation
    const messages = taskDb.getClarificationMessages(taskId)

    // If no messages, this is the start - add the initial prompt
    if (messages.length === 0) {
      // Add system context as first message
      taskDb.addClarificationMessage(
        taskId,
        'system',
        `Initial task request: "${task.originalPrompt}"`
      )

      // Generate initial clarifying questions
      return this.generateResponse(taskId, task, [])
    }

    // If user provided a message, add it
    if (userMessage) {
      taskDb.addClarificationMessage(taskId, 'user', userMessage)
    }

    // Get updated messages and generate response
    const updatedMessages = taskDb.getClarificationMessages(taskId)
    return this.generateResponse(taskId, task, updatedMessages)
  }

  /**
   * Generate AI response based on conversation history
   */
  private async generateResponse(
    taskId: string,
    task: TaskItem,
    messages: ClarificationMessage[]
  ): Promise<ClarifyResponse> {
    // Build conversation for Claude
    const claudeMessages: Anthropic.MessageParam[] = messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content
      }))

    // If no messages yet, start with the task
    if (claudeMessages.length === 0) {
      claudeMessages.push({
        role: 'user',
        content: `I need help refining this task:\n\n"${task.originalPrompt}"\n\nPlease ask me clarifying questions to understand the requirements better. Focus on technical details, edge cases, and acceptance criteria.`
      })
    }

    try {
      const response = await anthropic.messages.create({
        model: CLARIFICATION_MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: claudeMessages
      })

      const content = response.content[0]
      if (content.type !== 'text') {
        throw new Error('Unexpected response type')
      }

      const aiMessage = content.text

      // Save AI response
      taskDb.addClarificationMessage(taskId, 'assistant', aiMessage)

      // Parse response to determine if clarification is complete
      const isComplete = this.isClairficationComplete(aiMessage)
      const questions = this.extractQuestions(aiMessage)
      const suggestedRequirements = this.extractRequirements(aiMessage)

      return {
        message: aiMessage,
        questions: questions.length > 0 ? questions : undefined,
        suggestedRequirements: suggestedRequirements.length > 0 ? suggestedRequirements : undefined,
        isComplete
      }
    } catch (error) {
      console.error('[Clarification] Error calling Claude:', error)
      throw new Error('Failed to generate clarification response')
    }
  }

  /**
   * Check if the AI has provided final requirements
   */
  private isClairficationComplete(response: string): boolean {
    const lowerResponse = response.toLowerCase()
    // Look for indicators that the AI has finalized requirements
    return (
      lowerResponse.includes('technical requirements:') ||
      lowerResponse.includes('requirements:') && lowerResponse.includes('complexity:') ||
      lowerResponse.includes('final requirements') ||
      lowerResponse.includes('ready to proceed')
    )
  }

  /**
   * Extract questions from AI response
   */
  private extractQuestions(response: string): string[] {
    const questions: string[] = []
    const lines = response.split('\n')

    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed.endsWith('?') && trimmed.length > 10) {
        // Remove common prefixes
        const cleaned = trimmed
          .replace(/^[-*•]\s*/, '')
          .replace(/^\d+[.)]\s*/, '')
        questions.push(cleaned)
      }
    }

    return questions.slice(0, 5)  // Max 5 questions
  }

  /**
   * Extract requirements from AI response
   */
  private extractRequirements(response: string): string[] {
    const requirements: string[] = []

    // Look for bullet points after "requirements" section
    const lines = response.split('\n')
    let inRequirementsSection = false

    for (const line of lines) {
      const trimmed = line.trim().toLowerCase()

      // Detect requirements section
      if (trimmed.includes('requirement') && trimmed.includes(':')) {
        inRequirementsSection = true
        continue
      }

      // End requirements section on new section header
      if (inRequirementsSection && trimmed.includes(':') && !trimmed.startsWith('-') && !trimmed.startsWith('*')) {
        inRequirementsSection = false
        continue
      }

      // Extract bullet points
      if (inRequirementsSection) {
        const bulletMatch = line.match(/^[\s]*[-*•]\s*(.+)$/)
        if (bulletMatch) {
          requirements.push(bulletMatch[1].trim())
        }
      }
    }

    return requirements
  }

  /**
   * Finalize clarification and move task to pending
   */
  async finalize(taskId: string, requirements: string[]): Promise<TaskItem> {
    const task = taskDb.getTask(taskId)
    if (!task) {
      throw new Error('Task not found')
    }

    if (task.status !== 'draft') {
      throw new Error('Task is not in draft status')
    }

    // Get conversation for refined prompt
    const messages = taskDb.getClarificationMessages(taskId)
    const lastAiMessage = messages
      .filter(m => m.role === 'assistant')
      .pop()

    // Build refined prompt from conversation
    const refinedPrompt = await this.generateRefinedPrompt(task, messages)

    // Extract files and complexity from last AI message
    const files = lastAiMessage ? this.extractFiles(lastAiMessage.content) : []
    const complexity = lastAiMessage ? this.extractComplexity(lastAiMessage.content) : null

    // Delete existing requirements and add new ones
    taskDb.deleteRequirements(taskId)
    for (const req of requirements) {
      taskDb.addRequirement(taskId, req)
    }

    // Update task
    const updatedTask = taskDb.updateTask(taskId, {
      status: 'pending',
      refined_prompt: refinedPrompt,
      files_touched: files,
      estimated_complexity: complexity
    })

    return updatedTask!
  }

  /**
   * Generate a refined prompt from the conversation
   */
  private async generateRefinedPrompt(
    task: TaskItem,
    messages: ClarificationMessage[]
  ): Promise<string> {
    const conversation = messages
      .map(m => `${m.role}: ${m.content}`)
      .join('\n\n')

    try {
      const response = await anthropic.messages.create({
        model: CLARIFICATION_MODEL,
        max_tokens: 1024,
        system: 'You are a technical writer. Given a conversation about a software task, create a clear, concise task description that an AI coding assistant can execute. Include all relevant technical details, requirements, and constraints.',
        messages: [{
          role: 'user',
          content: `Original task: "${task.originalPrompt}"\n\nClarification conversation:\n${conversation}\n\nPlease write a refined, comprehensive task description.`
        }]
      })

      const content = response.content[0]
      if (content.type === 'text') {
        return content.text
      }
    } catch (error) {
      console.error('[Clarification] Error generating refined prompt:', error)
    }

    // Fallback to original prompt if generation fails
    return task.originalPrompt
  }

  /**
   * Extract file paths from AI response
   */
  private extractFiles(response: string): string[] {
    const files: string[] = []

    // Look for file paths (various formats)
    const patterns = [
      /`([^`]+\.[a-z]{1,4})`/gi,  // `filename.ext`
      /[\s]([a-zA-Z0-9_\-./]+\.[a-z]{1,4})[\s,]/gi,  // standalone paths
    ]

    for (const pattern of patterns) {
      const matches = response.matchAll(pattern)
      for (const match of matches) {
        const file = match[1]
        // Filter out common non-file matches
        if (!file.includes('http') && !file.startsWith('.') && file.length < 100) {
          files.push(file)
        }
      }
    }

    // Deduplicate
    return [...new Set(files)]
  }

  /**
   * Extract complexity estimate from AI response
   */
  private extractComplexity(response: string): 'low' | 'medium' | 'high' | null {
    const lowerResponse = response.toLowerCase()

    if (lowerResponse.includes('complexity: high') || lowerResponse.includes('complexity estimate: high')) {
      return 'high'
    }
    if (lowerResponse.includes('complexity: medium') || lowerResponse.includes('complexity estimate: medium')) {
      return 'medium'
    }
    if (lowerResponse.includes('complexity: low') || lowerResponse.includes('complexity estimate: low')) {
      return 'low'
    }

    return null
  }
}

// Export singleton
export const clarificationService = new ClarificationService()

export default clarificationService
