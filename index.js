/**
 * Host half of the fat fish usage overlay.
 *
 * Ships the always-on-top Windows widget (assets/FatFishHud.exe) with the
 * plugin: on load it installs the widget into %LOCALAPPDATA% and starts it,
 * then keeps its data file fresh: account balance, spend, FX rate, session
 * tokens, API call count, and the data update timestamp.
 */
import { spawn } from 'node:child_process'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))

/** True only for the Windows desktop host process launched by the Electron shell. */
const ON_WINDOWS_DESKTOP = process.platform === 'win32' && process.env.ELECTRON_RUN_AS_NODE === '1'

/** Fallback CNY-per-USD rate until the daily rate request succeeds. */
const FALLBACK_FX = 7.2

/**
 * Resolve the language passed to the desktop app data.
 * @returns a BCP 47 locale tag.
 */
function resolveLocale() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en'
  } catch {
    return 'en'
  }
}

/**
 * Format a wallet amount with two decimals and grouping.
 * @param value - numeric amount.
 * @returns display text.
 */
function formatAmount(value) {
  try {
    return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  } catch {
    return value.toFixed(2)
  }
}

/**
 * Flatten one user message's text blocks into a single task name.
 * @param content - message content blocks.
 * @returns collapsed plain text, or an empty string.
 */
function userText(content) {
  if (!Array.isArray(content)) return ''
  let text = ''
  for (const block of content) {
    if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      text += (text === '' ? '' : ' ') + block.text
    }
  }
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * Host plugin body: keep the desktop app's data file and usage counters fresh.
 * @param ctx - host plugin context.
 */
export function apply(ctx) {
  if (!ON_WINDOWS_DESKTOP) return

  const baseDir = join(process.env.LOCALAPPDATA ?? process.env.TEMP ?? HERE, 'dsh-fat-fish-hud')
  try {
    mkdirSync(baseDir, { recursive: true })
  } catch {
    /* A missing state directory only loses persistence. */
  }
  const dataPath = join(baseDir, 'data.json')
  const usagePath = join(baseDir, 'usage.json')
  const activePath = join(baseDir, 'active.json')
  const logPath = join(baseDir, 'host.log')
  const log = (message) => {
    try {
      appendFileSync(logPath, `[${new Date().toISOString()}] ${message}\n`)
    } catch {
      /* Logging is best-effort. */
    }
  }

  // Ship the widget with the plugin: install it under LOCALAPPDATA and start it.
  try {
    const assetPath = [join(HERE, 'assets', 'FatFishHud.exe'), join(HERE, 'FatFishHud.exe')]
      .find((candidate) => existsSync(candidate))
    const installedPath = join(baseDir, 'FatFishHud.exe')
    const versionPath = join(baseDir, 'app.version')
    let version = '0'
    try {
      version = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version ?? '0'
    } catch {
      /* The version marker is optional. */
    }
    let stored = ''
    try {
      stored = readFileSync(versionPath, 'utf8').trim()
    } catch {
      /* First install. */
    }
    if (assetPath !== undefined && stored !== version) {
      try {
        copyFileSync(assetPath, installedPath)
        writeFileSync(versionPath, version)
      } catch {
        /* A running widget locks its exe; the next start retries. */
      }
    }
    if (existsSync(installedPath)) {
      spawn(installedPath, [], { detached: true, stdio: 'ignore' }).unref()
    }
  } catch {
    /* The widget is optional; the data feed still works without it. */
  }

  const locale = resolveLocale()

  let balanceState = 'loading'
  let balanceAmount = null
  let balanceUpdated = ''
  let currency = 'CNY'
  let fx = FALLBACK_FX
  let spent = 0
  let lastBalance = null
  try {
    const saved = JSON.parse(readFileSync(usagePath, 'utf8'))
    if (Number.isFinite(saved.spent)) spent = saved.spent
    if (Number.isFinite(saved.lastBalance)) lastBalance = saved.lastBalance
    if (saved.currency === 'USD' || saved.currency === 'CNY') currency = saved.currency
  } catch {
    /* First run. */
  }

  const persistUsage = () => {
    try {
      writeFileSync(usagePath, JSON.stringify({ spent, lastBalance, currency }), 'utf8')
    } catch (error) {
      log(`usage file write failed: ${error.message}`)
    }
  }

  const writeData = (usage) => {
    const symbol = currency === 'USD' ? '$' : '¥'
    const payload = {
      balanceState,
      balanceAmount,
      balanceText: balanceAmount === null ? '' : `${symbol} ${formatAmount(balanceAmount)}`,
      balanceUpdated,
      currency,
      spendAmount: spent,
      spendText: `${symbol} ${spent.toFixed(2)}`,
      fx,
      tokens: usage.tokens,
      calls: usage.calls,
      tasks: usage.tasks,
      rate: usage.rate,
      cacheHit: usage.cacheHit,
      contextTokens: usage.contextTokens,
      contextWindow: usage.contextWindow,
      phase: usage.phase,
      progress: usage.progress,
      failedPhase: usage.failedPhase,
      failedKind: usage.failedKind,
      steps: usage.steps,
      elapsed: usage.elapsed,
      updatedAt: Date.now(),
    }
    try {
      const temporary = `${dataPath}.tmp`
      writeFileSync(temporary, JSON.stringify(payload), 'utf8')
      renameSync(temporary, dataPath)
    } catch (error) {
      log(`data file write failed: ${error.message}`)
    }
  }

  /** Refresh the CNY-per-USD rate used by the app's currency toggle. */
  const refreshFx = async () => {
    try {
      const response = await fetch('https://api.frankfurter.app/latest?from=CNY&to=USD', {
        signal: AbortSignal.timeout(8_000),
      })
      if (!response.ok) return
      const payload = await response.json()
      const usdPerCny = payload !== null && payload.rates !== undefined ? Number(payload.rates.USD) : NaN
      if (Number.isFinite(usdPerCny) && usdPerCny > 0) {
        fx = 1 / usdPerCny
      }
    } catch (error) {
      log(`fx rate read failed: ${error.message}`)
    }
  }

  /** Per-session fold cursors, so each tick only reads newly appended events. */
  const sessionUsage = new Map()

  /** Latest live assistant stream per session, used for the chip's phase ring. */
  const liveStreams = new Map()
  try {
    ctx.on('agent/assistant-stream', (payload) => {
      const agent = payload !== null && payload !== undefined ? payload.agent : undefined
      const frame = payload !== null && payload !== undefined ? payload.frame : undefined
      const session = agent !== null && agent !== undefined ? agent.session : undefined
      const sessionId = session !== null && session !== undefined ? session.id : undefined
      if (sessionId === undefined || frame === undefined || frame === null) return
      let live = liveStreams.get(sessionId)
      if (live === undefined) {
        live = { phase: 'thinking', answerChars: 0, reasoningChars: 0, at: 0 }
        liveStreams.set(sessionId, live)
      }
      live.at = Date.now()
      if (frame.type === 'start') {
        live.phase = 'thinking'
        live.answerChars = 0
        live.reasoningChars = 0
      } else if (frame.type === 'chunk') {
        const chunk = frame.chunk
        if (chunk !== null && chunk !== undefined) {
          if (chunk.type === 'reasoning-delta') {
            live.phase = 'thinking'
            live.reasoningChars += typeof chunk.text === 'string' ? chunk.text.length : 0
          } else if (chunk.type === 'text-delta') {
            live.phase = 'answering'
            live.answerChars += typeof chunk.text === 'string' ? chunk.text.length : 0
          } else if (chunk.type === 'tool-call-delta') {
            live.phase = 'analyzing'
          }
        }
      }
    })
  } catch (error) {
    log(`assistant stream watch failed: ${error.message}`)
  }

  /** Recent live failures (errors, network errors, request errors) per session. */
  const liveErrors = new Map()
  try {
    ctx.on('agent/error', (payload) => {
      const agent = payload !== null && payload !== undefined ? payload.agent : undefined
      const session = agent !== null && agent !== undefined ? agent.session : undefined
      const sessionId = session !== null && session !== undefined ? session.id : undefined
      if (sessionId === undefined) return
      liveErrors.set(sessionId, { at: Date.now() })
    })
  } catch (error) {
    log(`agent error watch failed: ${error.message}`)
  }
  try {
    ctx.on('agent/request-error', (payload, next) => {
      const agent = payload !== null && payload !== undefined ? payload.agent : undefined
      const session = agent !== null && agent !== undefined ? agent.session : undefined
      const sessionId = session !== null && session !== undefined ? session.id : undefined
      if (sessionId !== undefined) liveErrors.set(sessionId, { at: Date.now() })
      return next !== undefined ? next() : undefined
    })
  } catch (error) {
    log(`request error watch failed: ${error.message}`)
  }

  /** Cached session titles, refreshed occasionally because they rarely change. */
  const titleCache = new Map()

  /** Read the desktop window's active-session title written by FatFishHud.exe. */
  const readActiveTitle = () => {
    try {
      const raw = JSON.parse(readFileSync(activePath, 'utf8'))
      const title = raw !== null && typeof raw.title === 'string' ? raw.title : ''
      return title.replace(/\s*[—–-]\s*DeepSeek Harness\s*$/, '').trim()
    } catch {
      return ''
    }
  }

  /** Read one live session's title, cached for a minute. */
  const titleOf = (session, service) => {
    const id = session.id ?? 'current'
    const now = Date.now()
    const cached = titleCache.get(id)
    if (cached !== undefined && now - cached.at < 60_000) return cached.title
    let title = ''
    try {
      const snapshot = service.get(session)
      if (snapshot !== undefined && snapshot !== null && typeof snapshot.title === 'string') {
        title = snapshot.title
      }
    } catch {
      title = ''
    }
    titleCache.set(id, { title, at: now })
    return title
  }

  /**
   * Fold provider-reported token usage and the turn list from the most recently
   * active live session.
   * @returns exact token total, API call count, and recent tasks.
   */
  const collectUsage = () => {
    let agents
    try {
      agents = ctx.get('agents')
    } catch {
      agents = undefined
    }
    const list = agents !== undefined && agents !== null && typeof agents.list === 'function'
      ? agents.list()
      : []
    if (!Array.isArray(list) || list.length === 0) {
      return { tokens: null, calls: null, tasks: [], rate: 0, cacheHit: 0, contextTokens: null, contextWindow: null }
    }
    const sessions = []
    for (const agent of list) {
      const candidate = agent !== null && agent !== undefined ? agent.session : undefined
      if (candidate !== undefined && candidate !== null) sessions.push(candidate)
    }
    if (sessions.length === 0) {
      return { tokens: null, calls: null, tasks: [], rate: 0, cacheHit: 0, contextTokens: null, contextWindow: null }
    }
    const activeTitle = readActiveTitle()
    let session = null
    if (activeTitle !== '') {
      let titleService
      try {
        titleService = ctx.get('sessionTitle')
      } catch {
        titleService = undefined
      }
      if (titleService !== undefined && titleService !== null && typeof titleService.get === 'function') {
        for (const candidate of sessions) {
          const title = titleOf(candidate, titleService)
          if (title !== '' && (title === activeTitle || title.startsWith(activeTitle) || activeTitle.startsWith(title))) {
            session = candidate
            break
          }
        }
      }
    }
    if (session === null) {
      let best = null
      for (const candidate of sessions) {
        const end = Number(candidate.seq) || 0
        const last = end > 0 ? Number(candidate.eventAt(end - 1)?.time) || 0 : 0
        if (best === null || last > best.time) best = { time: last, session: candidate }
      }
      session = best.session
    }
    const end = Number(session.seq) || 0
    const id = session.id ?? 'current'
    let state = sessionUsage.get(id)
    if (state === undefined || state.index > end) {
      state = {
        index: 0,
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        calls: 0,
        currentTurn: null,
        turns: [],
        rateHistory: [],
        toolNames: {},
      }
      sessionUsage.set(id, state)
    }
    for (let seq = state.index; seq < end; seq += 1) {
      const event = session.eventAt(seq)
      if (event === null || event === undefined) continue
      if (event.type === 'turn/start') {
        const turn = Number(event.data?.turn)
        if (Number.isFinite(turn)) {
          state.currentTurn = turn
          liveErrors.delete(id)
          if (!state.turns.some((entry) => entry.turn === turn)) {
            state.turns.push({
              turn,
              name: '',
              done: false,
              failed: false,
              phase: 'thinking',
              failedPhase: null,
              startedAt: Number(event.time) || Date.now(),
              steps: 0,
              exportFailed: false,
              failedKind: null,
            })
          }
          const started = state.turns.find((entry) => entry.turn === turn)
          if (started !== undefined) {
            started.startedAt = Number(event.time) || Date.now()
            started.steps = 0
          }
        }
        continue
      }
      if (event.type === 'turn/end') {
        const turn = Number(event.data?.turn)
        const entry = state.turns.find((item) => item.turn === turn)
        if (entry !== undefined) {
          entry.done = true
          const kind = event.data?.reason?.kind
          entry.failed = kind === 'error' || kind === 'blocked' || kind === 'max-tokens' || kind === 'aborted'
          entry.failedPhase = entry.failed ? entry.phase : null
          entry.failedKind = entry.failed ? kind : null
        }
        continue
      }
      if (event.type === 'user/message') {
        const source = event.data?.source
        if (source?.kind === 'user' && state.currentTurn !== null) {
          const entry = state.turns.find((item) => item.turn === state.currentTurn)
          if (entry !== undefined && entry.name === '') {
            entry.name = userText(event.data?.content).slice(0, 4000)
          }
        }
        continue
      }
      if (event.type === 'step/start') {
        const turn = Number(event.data?.turn)
        const entry = state.turns.find((item) => item.turn === turn)
        if (entry !== undefined) entry.steps += 1
        continue
      }
      if (event.type === 'tool/call') {
        const turn = Number(event.data?.turn)
        const entry = state.turns.find((item) => item.turn === turn)
        if (entry !== undefined) entry.phase = 'analyzing'
        const callId = event.data?.callId
        if (typeof callId === 'string') state.toolNames[callId] = event.data?.name
        continue
      }
      if (event.type === 'tool/result') {
        const turn = Number(event.data?.turn)
        const entry = state.turns.find((item) => item.turn === turn)
        const message = event.data?.message
        const callId = message !== null && message !== undefined ? message.toolCallId : undefined
        const name = callId !== undefined ? state.toolNames[callId] : undefined
        const isError = message !== null && message !== undefined && message.isError === true
        if (entry !== undefined && isError && typeof name === 'string' && /present|deliverable|export/i.test(name)) {
          entry.exportFailed = true
        }
        continue
      }
      if (event.type !== 'assistant/message') continue
      const content = event.data?.message?.content
      const hasToolCall = Array.isArray(content) && content.some((block) => block !== null && typeof block === 'object' && block.type === 'tool-call')
      const messageTurn = Number(event.data?.turn)
      const messageEntry = state.turns.find((item) => item.turn === messageTurn)
      if (messageEntry !== undefined) messageEntry.phase = hasToolCall ? 'analyzing' : 'answering'
      const usage = event.data !== undefined && event.data !== null ? event.data.usage : undefined
      if (usage === undefined || usage === null || typeof usage !== 'object') continue
      state.input += Number(usage.inputTokens) || 0
      state.output += Number(usage.outputTokens) || 0
      state.cacheRead += Number(usage.cacheReadTokens) || 0
      state.cacheWrite += Number(usage.cacheWriteTokens) || 0
      state.calls += 1
    }
    state.index = end
    const tokens = state.input + state.output + state.cacheRead + state.cacheWrite
    const now = Date.now()
    const history = state.rateHistory
    history.push({ tokens, at: now })
    while (history.length > 1 && now - history[0].at > 5000) history.shift()
    let rate = 0
    if (history.length >= 2) {
      const oldest = history[0]
      const elapsed = (now - oldest.at) / 1000
      if (elapsed > 0) rate = Math.max(0, Math.round((tokens - oldest.tokens) / elapsed))
    }
    const promptTokens = state.input + state.cacheRead + state.cacheWrite
    const cacheHit = promptTokens > 0 ? state.cacheRead / promptTokens : 0
    let contextTokens = null
    let contextWindow = null
    try {
      const meter = ctx.get('tokenMeter')
      if (meter !== undefined && meter !== null && typeof meter.contextPressure === 'function') {
        const pressure = meter.contextPressure(session)
        if (pressure !== null && pressure !== undefined) {
          if (Number.isFinite(pressure.pressureTokens)) contextTokens = pressure.pressureTokens
          if (Number.isFinite(pressure.contextWindow)) contextWindow = pressure.contextWindow
        }
      }
    } catch {
      contextTokens = null
      contextWindow = null
    }
    const tasks = state.turns
      .slice()
      .sort((left, right) => right.turn - left.turn)
      .slice(0, 30)
      .map((entry) => ({
        number: entry.turn,
        name: entry.name === '' ? `任务 ${entry.turn}` : entry.name,
        state: entry.exportFailed ? 'failed' : entry.failed ? 'warn' : entry.done ? 'done' : 'running',
      }))
    let phase = 'thinking'
    let progress = 0
    let failedPhase = null
    let failedKind = null
    let steps = 0
    let elapsed = 0
    if (state.turns.length > 0) {
      const latest = state.turns.slice().sort((left, right) => right.turn - left.turn)[0]
      steps = Number(latest.steps) || 0
      if (!latest.done && latest.startedAt) {
        elapsed = Math.max(0, Math.round((Date.now() - latest.startedAt) / 1000))
      }
      if (latest.exportFailed) {
        phase = 'failed'
        failedKind = 'export'
        failedPhase = latest.failedPhase !== null && latest.failedPhase !== undefined ? latest.failedPhase : latest.phase
        progress = 1
      } else if (latest.failed) {
        phase = 'warn'
        failedKind = latest.failedKind !== null && latest.failedKind !== undefined ? latest.failedKind : 'error'
        failedPhase = latest.failedPhase !== null && latest.failedPhase !== undefined ? latest.failedPhase : latest.phase
        progress = 1
      } else if (latest.done) {
        phase = 'done'
        progress = 1
      } else {
        phase = latest.phase || 'thinking'
        const live = liveStreams.get(id)
        if (live !== undefined && Date.now() - live.at < 3000) {
          phase = live.phase
          if (phase === 'answering') {
            progress = Math.min(0.95, live.answerChars / 1200)
          }
        }
        const liveError = liveErrors.get(id)
        if (liveError !== undefined && liveError.at > (live !== undefined ? live.at : 0)) {
          phase = 'warn'
          failedKind = 'error'
          failedPhase = live !== undefined ? live.phase : latest.phase || 'thinking'
          progress = 1
        }
        if (phase === 'answering' && progress <= 0) progress = 0.05
      }
    }
    return {
      tokens,
      calls: state.calls,
      tasks,
      rate,
      cacheHit,
      contextTokens,
      contextWindow,
      phase,
      progress,
      failedPhase,
      failedKind,
      steps,
      elapsed,
    }
  }

  const pollBalance = async () => {
    let account
    try {
      account = ctx.get('deepseekAccount')
    } catch {
      account = undefined
    }
    if (account === undefined || account === null || typeof account.getBalance !== 'function') {
      balanceState = 'unavailable'
      return
    }
    let result
    try {
      result = await account.getBalance({
        version: process.env.DSH_CLIENT_VERSION || process.env.DSH_VERSION || '0.0.0',
        locale,
        timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      })
    } catch (error) {
      balanceState = 'failed'
      log(`balance read failed: ${error.message}`)
      return
    }
    if (result === null || result === undefined) {
      balanceState = 'signed-out'
      return
    }
    if (result.status !== 'ready') {
      balanceState = 'failed'
      return
    }
    const wallets = Array.isArray(result.value) ? result.value : []
    const bonus = Array.isArray(result.bonusWallets) ? result.bonusWallets : []
    const primary = wallets[0] !== undefined ? wallets[0] : bonus[0]
    const nextCurrency = primary !== undefined && primary !== null && primary.currency === 'USD' ? 'USD' : 'CNY'
    let total = 0
    for (const wallet of wallets.concat(bonus)) {
      if (wallet === null || typeof wallet !== 'object' || wallet.currency !== nextCurrency) continue
      const value = Number(wallet.balance)
      if (Number.isFinite(value)) total += value
    }
    if (nextCurrency !== currency) {
      currency = nextCurrency
      lastBalance = null
    }
    if (lastBalance !== null && total < lastBalance) spent += lastBalance - total
    lastBalance = total
    persistUsage()
    balanceState = 'ready'
    balanceAmount = total
    try {
      balanceUpdated = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    } catch {
      balanceUpdated = ''
    }
    writeData(collectUsage())
  }

  let stopped = false
  const tick = () => {
    if (stopped) return
    writeData(collectUsage())
  }
  void refreshFx()
  void pollBalance()
  tick()
  const fastTimer = setInterval(tick, 1_000)
  const slowTimer = setInterval(() => {
    void pollBalance()
  }, 8_000)
  const fxTimer = setInterval(() => {
    void refreshFx()
  }, 6 * 60 * 60 * 1_000)

  ctx.effect(() => () => {
    stopped = true
    clearInterval(fastTimer)
    clearInterval(slowTimer)
    clearInterval(fxTimer)
  }, 'fat-fish-hud: data refresh')
}
