import { create } from 'zustand'
import type {
  AgentState,
  TaskItem,
  QueueState,
  SidebarPanel,
  Tab,
  VerticalTab,
  Repository
} from '@/lib/types'

type TaskItemFilter = 'all' | 'draft' | 'pending' | 'claimed' | 'in_progress' | 'done' | 'failed'

interface AppState {
  // UI State
  tabs: Tab[]
  activeTabId: string
  sidebarPanel: SidebarPanel
  verticalTabs: VerticalTab[]
  repositories: Repository[]

  // Core State
  agents: AgentState[]
  terminalOutputs: Map<number, string>
  selectedAgentId: number | null
  isConnected: boolean

  // Task System State (SQLite-backed)
  taskItems: TaskItem[]
  taskItemFilter: TaskItemFilter
  queueState: QueueState | null
  selectedTaskId: string | null
  isCreatingTask: boolean
  isClarifying: boolean

  // Tab Actions
  addTab: (tab: Tab) => void
  removeTab: (tabId: string) => void
  setActiveTab: (tabId: string) => void

  // Sidebar Actions
  setSidebarPanel: (panel: SidebarPanel) => void
  toggleSidebarPanel: (panel: SidebarPanel) => void

  // Vertical Tab Actions
  addVerticalTab: (tab: VerticalTab) => void
  removeVerticalTab: (tabId: string) => void

  // Repository Actions
  setRepositories: (repos: Repository[]) => void
  connectRepository: (repoId: string) => void
  disconnectRepository: (repoId: string) => void

  // Agent Actions
  setAgents: (agents: AgentState[]) => void
  updateAgent: (agent: AgentState) => void
  appendTerminalOutput: (agentId: number, data: string) => void
  clearTerminalOutput: (agentId: number) => void
  selectAgent: (id: number | null) => void
  setConnected: (connected: boolean) => void

  // Task System Actions
  setTaskItems: (tasks: TaskItem[]) => void
  addTaskItem: (task: TaskItem) => void
  updateTaskItem: (task: TaskItem) => void
  removeTaskItem: (taskId: string) => void
  setQueueState: (state: QueueState) => void
  setTaskItemFilter: (filter: TaskItemFilter) => void
  selectTask: (taskId: string | null) => void
  setCreatingTask: (creating: boolean) => void
  setClarifying: (clarifying: boolean) => void

  // Selectors
  getAgentById: (id: number) => AgentState | undefined
  getTaskItemById: (id: string) => TaskItem | undefined
  getTerminalOutput: (agentId: number) => string
  getActiveAgents: () => AgentState[]
  getPendingTaskItems: () => TaskItem[]
  getInProgressTaskItems: () => TaskItem[]
  getCompletedTaskItems: () => TaskItem[]
}

const TERMINAL_OUTPUT_LIMIT = 50000

// Mock repositories for demo
const mockRepositories: Repository[] = [
  {
    id: '1',
    name: 'e2b',
    full_name: 'user/e2b',
    description: 'E2B Agent Dashboard',
    connected: false
  },
  {
    id: '2',
    name: 'claude-code',
    full_name: 'anthropic/claude-code',
    description: 'Claude Code CLI',
    connected: false
  },
  {
    id: '3',
    name: 'hilt',
    full_name: 'user/hilt',
    description: 'AI Agent Orchestration Platform',
    connected: false
  }
]

export const useAppStore = create<AppState>((set, get) => ({
  // Initial UI State
  tabs: [{ id: 'home', type: 'home', title: 'Home' }],
  activeTabId: 'home',
  sidebarPanel: null,
  verticalTabs: [],
  repositories: mockRepositories,

  // Initial Core State
  agents: [],
  terminalOutputs: new Map(),
  selectedAgentId: null,
  isConnected: false,

  // Initial Task System State (SQLite-backed)
  taskItems: [],
  taskItemFilter: 'all',
  queueState: null,
  selectedTaskId: null,
  isCreatingTask: false,
  isClarifying: false,

  // Tab Actions
  addTab: (tab) => set((state) => {
    const exists = state.tabs.find(t => t.id === tab.id)
    if (exists) {
      return { activeTabId: tab.id }
    }
    return {
      tabs: [...state.tabs, tab],
      activeTabId: tab.id
    }
  }),

  removeTab: (tabId) => set((state) => {
    if (tabId === 'home') return state
    const newTabs = state.tabs.filter(t => t.id !== tabId)
    const newActiveId = state.activeTabId === tabId
      ? newTabs[newTabs.length - 1]?.id || 'home'
      : state.activeTabId
    return {
      tabs: newTabs,
      activeTabId: newActiveId
    }
  }),

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  // Sidebar Actions
  setSidebarPanel: (panel) => set({ sidebarPanel: panel }),

  toggleSidebarPanel: (panel) => set((state) => ({
    sidebarPanel: state.sidebarPanel === panel ? null : panel
  })),

  // Vertical Tab Actions
  addVerticalTab: (tab) => set((state) => {
    const exists = state.verticalTabs.find(t => t.id === tab.id)
    if (exists) return state

    // Max 3 vertical tabs - remove oldest if needed
    const newTabs = state.verticalTabs.length >= 3
      ? [...state.verticalTabs.slice(1), tab]
      : [...state.verticalTabs, tab]
    return { verticalTabs: newTabs }
  }),

  removeVerticalTab: (tabId) => set((state) => ({
    verticalTabs: state.verticalTabs.filter(t => t.id !== tabId)
  })),

  // Repository Actions
  setRepositories: (repos) => set({ repositories: repos }),

  connectRepository: (repoId) => set((state) => {
    const repo = state.repositories.find(r => r.id === repoId)
    if (!repo) return state

    const updatedRepos = state.repositories.map(r =>
      r.id === repoId ? { ...r, connected: true } : r
    )

    const newTab: Tab = {
      id: `repo-${repoId}`,
      type: 'repo',
      title: repo.name,
      repoId
    }

    const tabExists = state.tabs.find(t => t.id === newTab.id)
    if (tabExists) {
      return {
        repositories: updatedRepos,
        activeTabId: newTab.id
      }
    }

    return {
      repositories: updatedRepos,
      tabs: [...state.tabs, newTab],
      activeTabId: newTab.id
    }
  }),

  disconnectRepository: (repoId) => set((state) => ({
    repositories: state.repositories.map(r =>
      r.id === repoId ? { ...r, connected: false } : r
    ),
    tabs: state.tabs.filter(t => t.id !== `repo-${repoId}`),
    activeTabId: state.activeTabId === `repo-${repoId}` ? 'home' : state.activeTabId
  })),

  // Agent Actions
  setAgents: (agents) => set((state) => {
    const newState: Partial<AppState> = { agents }
    if (!state.selectedAgentId && agents.length > 0) {
      newState.selectedAgentId = agents[0].id
    }
    return newState
  }),

  updateAgent: (agent) => set((state) => {
    const existingIndex = state.agents.findIndex(a => a.id === agent.id)
    if (existingIndex >= 0) {
      const newAgents = [...state.agents]
      newAgents[existingIndex] = agent
      return { agents: newAgents }
    } else {
      const newState: Partial<AppState> = { agents: [...state.agents, agent] }
      if (!state.selectedAgentId) {
        newState.selectedAgentId = agent.id
      }
      return newState
    }
  }),

  selectAgent: (id) => set({ selectedAgentId: id }),

  setConnected: (connected) => set({ isConnected: connected }),

  appendTerminalOutput: (agentId, data) => set((state) => {
    const newOutputs = new Map(state.terminalOutputs)
    const currentOutput = newOutputs.get(agentId) || ''
    const newOutput = currentOutput + data
    const cappedOutput = newOutput.length > TERMINAL_OUTPUT_LIMIT
      ? newOutput.slice(-TERMINAL_OUTPUT_LIMIT)
      : newOutput
    newOutputs.set(agentId, cappedOutput)
    return { terminalOutputs: newOutputs }
  }),

  clearTerminalOutput: (agentId) => set((state) => {
    const newOutputs = new Map(state.terminalOutputs)
    newOutputs.delete(agentId)
    return { terminalOutputs: newOutputs }
  }),

  // Task System Actions
  setTaskItems: (taskItems) => set({ taskItems }),

  addTaskItem: (task) => set((state) => ({
    taskItems: [task, ...state.taskItems]
  })),

  updateTaskItem: (task) => set((state) => ({
    taskItems: state.taskItems.map(t => t.id === task.id ? task : t)
  })),

  removeTaskItem: (taskId) => set((state) => ({
    taskItems: state.taskItems.filter(t => t.id !== taskId),
    selectedTaskId: state.selectedTaskId === taskId ? null : state.selectedTaskId
  })),

  setQueueState: (queueState) => set({ queueState }),

  setTaskItemFilter: (taskItemFilter) => set({ taskItemFilter }),

  selectTask: (selectedTaskId) => set({ selectedTaskId }),

  setCreatingTask: (isCreatingTask) => set({ isCreatingTask }),

  setClarifying: (isClarifying) => set({ isClarifying }),

  // Selectors
  getAgentById: (id) => get().agents.find(a => a.id === id),

  getTaskItemById: (id) => get().taskItems.find(t => t.id === id),

  getTerminalOutput: (agentId) => get().terminalOutputs.get(agentId) || '',

  getActiveAgents: () => get().agents.filter(a =>
    a.status === 'working' ||
    a.status === 'claiming' ||
    a.status === 'initializing'
  ),

  getPendingTaskItems: () => get().taskItems.filter(t => t.status === 'pending' || t.status === 'draft'),

  getInProgressTaskItems: () => get().taskItems.filter(t => t.status === 'in_progress' || t.status === 'claimed'),

  getCompletedTaskItems: () => get().taskItems.filter(t => t.status === 'done'),
}))

// Hook for filtered task items based on current filter
export const useFilteredTaskItems = () => {
  const taskItems = useAppStore(state => state.taskItems)
  const taskItemFilter = useAppStore(state => state.taskItemFilter)

  if (taskItemFilter === 'all') {
    return taskItems
  }

  return taskItems.filter(task => task.status === taskItemFilter)
}

// Hook for selected task item
export const useSelectedTaskItem = () => {
  const selectedTaskId = useAppStore(state => state.selectedTaskId)
  const taskItems = useAppStore(state => state.taskItems)

  return taskItems.find(t => t.id === selectedTaskId) || null
}
