import './style.css'

type Agent = 'langchain' | 'adk'

const ENDPOINTS: Record<Agent, string> = {
  langchain: '/agent/invoke',
  adk: '/adk-agent/invoke',
}

const icons = {
  terminal: '<path d="m5 7 5 5-5 5m8 0h6"/>',
  moon: '<path d="M20.9 13.4A9 9 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.2-3.6A7.5 7.5 0 1 1 20 11.5Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  pencil: '<path d="m14.5 5.5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/>',
  list: '<path d="m3 6 1.5 1.5L7 5m-4 7 1.5 1.5L7 11m-4 7 1.5 1.5L7 17M11 6h10m-10 6h10m-10 6h10"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
}

function icon(name: keyof typeof icons): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
}

const starters = [
  { icon: 'compass', title: 'Explore a topic', prompt: 'Help me understand ' },
  { icon: 'pencil', title: 'Draft something', prompt: 'Help me write ' },
  { icon: 'list', title: 'Make a plan', prompt: 'Help me make a step-by-step plan for ' },
] as const

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <div class="shell">
    <aside class="sidebar" aria-label="Workspace">
      <div class="sidebar-header">
        <span class="brand">${icon('terminal')} scyes</span>
        <button id="new-chat" class="toolbar-button" type="button" aria-label="New chat">${icon('plus')} New</button>
      </div>
      <div class="sidebar-section">
        <p class="section-label">Current chat</p>
        <div class="current-chat">${icon('chat')}<span id="chat-title">New conversation</span></div>
      </div>
      <div class="sidebar-footer">${icon('layers')} Self-hosted</div>
    </aside>
    <div class="main-pane">
      <header class="topbar">
        <span class="topbar-title">${icon('chat')} Chat</span>
        <button id="theme-toggle" class="toolbar-button theme-toggle" type="button" aria-label="Dark mode" title="Toggle dark mode" aria-pressed="false">
          <span class="theme-moon">${icon('moon')}</span><span class="theme-sun">${icon('sun')}</span>
        </button>
      </header>
      <main class="workspace">
        <div class="content">
          <section id="intro" class="intro" aria-labelledby="welcome-heading">
            <span class="intro-icon">${icon('terminal')}</span>
            <h1 id="welcome-heading">New conversation</h1>
            <p>Choose an agent and send a message to get started.</p>
            <div class="suggestions" role="group" aria-label="Starter prompts">
              ${starters.map((starter, index) => `
                <button class="toolbar-button starter" type="button" data-starter="${index}">
                  ${icon(starter.icon)} ${starter.title}
                </button>`).join('')}
            </div>
          </section>
          <section id="chat-window" class="chat-window" role="log" aria-label="Conversation" tabindex="0" hidden></section>
          <div class="composer-area">
            <form id="chat-form" class="composer">
              <div class="composer-box">
                <textarea id="message-input" rows="1" placeholder="Message…" aria-label="Message your agent"></textarea>
                <button id="send-button" class="send-button" type="submit">${icon('arrow')} Send</button>
              </div>
              <div class="composer-footer">
                <label class="agent-picker">
                  ${icon('layers')}
                  <select id="agent-select" aria-label="Choose agent">
                    <option value="langchain">LangChain</option>
                    <option value="adk">Google ADK</option>
                  </select>
                  <span class="picker-chevron">${icon('chevron')}</span>
                </label>
                <span class="composer-hint"><kbd>Enter</kbd> to send <span>·</span> <kbd>Shift+Enter</kbd> for a new line</span>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  </div>
`

const chatWindow = document.querySelector<HTMLElement>('#chat-window')!
const intro = document.querySelector<HTMLElement>('#intro')!
const workspace = document.querySelector<HTMLElement>('.workspace')!
const chatTitle = document.querySelector<HTMLElement>('#chat-title')!
const newChat = document.querySelector<HTMLButtonElement>('#new-chat')!
const form = document.querySelector<HTMLFormElement>('#chat-form')!
const input = document.querySelector<HTMLTextAreaElement>('#message-input')!
const sendButton = document.querySelector<HTMLButtonElement>('#send-button')!
const agentSelect = document.querySelector<HTMLSelectElement>('#agent-select')!
const themeToggle = document.querySelector<HTMLButtonElement>('#theme-toggle')!
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
const themeKey = 'scyes-color-theme'
let theme: 'light' | 'dark' | null = null
try {
  const saved = localStorage.getItem(themeKey)
  if (saved === 'light' || saved === 'dark') theme = saved
} catch { /* Storage may be unavailable. */ }

function applyTheme() {
  const activeTheme = theme ?? (systemTheme.matches ? 'dark' : 'light')
  document.documentElement.dataset.theme = activeTheme
  themeToggle.setAttribute('aria-pressed', String(activeTheme === 'dark'))
}

applyTheme()
systemTheme.addEventListener('change', applyTheme)
themeToggle.addEventListener('click', () => {
  theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  applyTheme()
  try { localStorage.setItem(themeKey, theme) } catch { /* The theme still applies for this page. */ }
})

function resizeInput() {
  input.style.height = 'auto'
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`
}

function addMessage(role: 'user' | 'agent' | 'thinking' | 'error', text: string): HTMLElement {
  const message = document.createElement('article')
  message.className = `message ${role}`
  if (role === 'thinking') {
    message.innerHTML = '<span class="activity-dot" aria-hidden="true"></span>Thinking…'
  } else {
    const label = role === 'user' ? 'You' : role === 'error' ? 'Request failed' : 'scyes'
    message.innerHTML = `<div class="message-label">${label}</div><div class="message-content"></div>`
    message.querySelector('.message-content')!.textContent = text
  }
  chatWindow.appendChild(message)
  chatWindow.scrollTop = chatWindow.scrollHeight
  return message
}

function outputText(output: unknown): string {
  if (typeof output === 'string') return output
  if (Array.isArray(output)) return output.map((item) => typeof item === 'object' && item !== null && 'text' in item ? String(item.text) : String(item)).join('')
  return output == null ? 'No response generated.' : JSON.stringify(output)
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-starter]')) {
  button.addEventListener('click', () => {
    const { prompt } = starters[Number(button.dataset.starter)]
    const previous = starters.find((starter) => input.value.startsWith(starter.prompt))
    const draft = input.value.slice(previous?.prompt.length ?? 0).trimStart()
    input.value = prompt + draft
    resizeInput()
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  })
}

newChat.addEventListener('click', () => {
  chatWindow.replaceChildren()
  chatWindow.hidden = true
  intro.hidden = false
  workspace.classList.remove('has-conversation')
  chatTitle.textContent = 'New conversation'
  input.value = ''
  resizeInput()
  input.focus({ preventScroll: true })
  workspace.scrollTop = 0
})

input.addEventListener('input', resizeInput)
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    form.requestSubmit()
  }
})

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const message = input.value.trim()
  if (!message || sendButton.disabled) return
  const agent = agentSelect.value as Agent
  if (chatWindow.hidden) {
    workspace.classList.add('has-conversation')
    intro.hidden = true
    chatWindow.hidden = false
    chatTitle.textContent = message.replace(/\s+/g, ' ')
    workspace.scrollTop = 0
  }
  addMessage('user', message)
  input.value = ''
  resizeInput()
  if (document.activeElement === sendButton) input.focus()
  sendButton.disabled = true
  newChat.disabled = true
  const thinking = addMessage('thinking', '')
  try {
    const response = await fetch(ENDPOINTS[agent], {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: message }),
    })
    const data: { output?: unknown; detail?: unknown } | null = await response.json().catch(() => null)
    if (!response.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : `The agent request failed (${response.status}).`)
    if (!data) throw new Error('The agent returned an unreadable response.')
    thinking.remove()
    addMessage('agent', outputText(data.output))
  } catch (error) {
    thinking.remove()
    addMessage('error', error instanceof Error ? error.message : 'Unable to reach the agent.')
  } finally {
    sendButton.disabled = false
    newChat.disabled = false
  }
})
