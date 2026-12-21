import { useEffect, useMemo, useState } from 'react'
import {
  RED,
  BLUE,
  otherTeam,
  generateLayout,
  deriveView,
  generateDuoLayout,
  deriveDuoView,
  randomBaseSeed,
  deriveBoardSeed,
} from './lib/key.js'
import {
  encodeShareCode,
  decodeShareCode,
  partnerRole,
  boardChar,
  normalizeBoardChar,
  FIRST_BOARD,
  MIN_TURNS,
  MAX_TURNS,
  DEFAULT_TURNS,
} from './lib/code.js'

const MODE_LABEL = { duel: 'DUEL', solo: 'SOLO CO-OP', duo: 'DUO CO-OP' }

const CELL_STYLE = {
  R: 'bg-danger text-white',
  B: 'bg-primary text-white',
  G: 'bg-success text-white',
  X: 'bg-dark text-white',
  N: 'text-white',
}
// Bootstrap has no brown; bystanders get one inline solid color.
const BYSTANDER_BROWN = '#8b5a2b'

// Board state lives in the URL hash (#/CODE/ROLE, plus /P for
// one-phone) so a refresh restores the same key card, hidden.
function writeBoardUrl(codeValue, roleValue, isOnePhone) {
  const hash = `#/${codeValue}/${roleValue}${isOnePhone ? '/P' : ''}`
  window.history.replaceState(null, '', hash)
}

function clearBoardUrl() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

function readBoardUrl() {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/')
  if (parts.length < 2) return null
  try {
    const payload = decodeShareCode(parts[0])
    const roleValue = parts[1].toUpperCase()
    const validRoles = payload.mode === 'duo' ? ['A', 'B'] : [RED, BLUE]
    if (!validRoles.includes(roleValue)) return null
    return {
      payload,
      code: encodeShareCode(payload),
      role: roleValue,
      onePhone: parts[2]?.toUpperCase() === 'P',
    }
  } catch {
    return null
  }
}

function teamButtonClass(active) {
  return `btn btn-lg w-100 rounded-0 ${active ? 'btn-dark' : 'btn-outline-dark'}`
}

const RULES = {
  duel: {
    title: 'DUEL',
    sections: [
      {
        heading: 'GOAL',
        lines: ['First team to find all its agents wins.'],
      },
      {
        heading: 'SET UP',
        lines: [
          'Lay out 25 word cards in a 5 x 5 grid.',
          'Everyone sees the words; only spymasters see the key.',
          'One spymaster plays RED, one plays BLUE.',
          'Starting team has 9 agents, other team has 8.',
        ],
      },
      {
        heading: 'READ THE KEY',
        lines: [
          'Tap SHOW KEY to reveal it, HIDE KEY to cover it.',
          'Your color is your agents; the other team looks brown.',
          'Black is the assassin, brown is a bystander.',
          'The key hides if you switch apps; guessers must not look.',
        ],
      },
      {
        heading: 'PLAY A TURN',
        lines: [
          'Spymaster gives one word + a number of linked words.',
          'Team touches one card at a time, up to clue number + 1 guesses.',
          'Own agent: cover it and guess again.',
          'Bystander or other agent: turn ends.',
          "Other team's agent also scores for them.",
          'Then the other team plays.',
        ],
      },
      {
        heading: 'WIN OR LOSE',
        lines: [
          'Find all your agents first to win (9 if you started, else 8).',
          'Touch the assassin: you lose at once.',
        ],
      },
      {
        heading: 'NEXT GAME',
        lines: [
          'Lay out new words, pick a new board character, tap NEW BOARD.',
          'On two phones, tell your partner the new character.',
        ],
      },
    ],
  },
  solo: {
    title: 'SOLO CO-OP',
    sections: [
      {
        heading: 'GOAL',
        lines: ['Find all 9 targets before turns run out.'],
      },
      {
        heading: 'SET UP',
        lines: [
          'Lay out 25 word cards in a 5 x 5 grid.',
          'Guessers see the words; only the spymaster sees the key.',
          'Target team has 9 targets, other color has 8 decoys.',
          'Only a spymaster joins with this code — never a guesser.',
        ],
      },
      {
        heading: 'READ THE KEY',
        lines: [
          'Tap SHOW KEY to reveal it, HIDE KEY to cover it.',
          'Target color is targets, other color is decoys.',
          'Black is an assassin, brown is a bystander.',
          'The key hides if you switch apps; guessers must not look.',
        ],
      },
      {
        heading: 'PLAY A TURN',
        lines: [
          'Spymaster gives one word + a number of linked targets.',
          'Guessers touch one card at a time.',
          'Target: found, and you may guess again.',
          'Decoy or bystander: the round ends.',
          'Tap END TURN after each round to spend one turn.',
        ],
      },
      {
        heading: 'WIN OR LOSE',
        lines: [
          'Find all 9 before 0 turns: you win.',
          'Touch the assassin: you lose at once.',
          'Turns reach 0 with targets left: you lose.',
        ],
      },
      {
        heading: 'NEXT GAME',
        lines: [
          'Lay out new words, pick a new board character, tap NEW BOARD.',
          'On two phones, tell your partner the new character.',
        ],
      },
    ],
  },
  duo: {
    title: 'DUO CO-OP',
    sections: [
      {
        heading: 'GOAL',
        lines: ['Together find all 15 targets before turns run out.'],
      },
      {
        heading: 'SET UP',
        lines: [
          'Lay out 25 word cards in a 5 x 5 grid; agree which row is the top.',
          'Two players: each of you clues and guesses in turn.',
          'Each side has 9 targets, 3 shared — 15 in all.',
          'Each side has its own assassins, 1 of them shared.',
        ],
      },
      {
        heading: 'READ THE KEY',
        lines: [
          'Tap SHOW KEY to reveal it, HIDE KEY to cover it.',
          'Green is your targets, black is your assassin, brown is a bystander.',
          "Partner's targets can look brown on your key.",
          'With 2+ assassins: your green can be their black, and vice versa.',
          'The key hides if you switch apps.',
        ],
      },
      {
        heading: 'PLAY A TURN',
        lines: [
          'Clue-giver gives one word + a number, pointing to green on their key.',
          'Partner touches one card at a time.',
          "Green on clue-giver's key: found, counts to the 15.",
          "Brown on clue-giver's key: round ends; black: game over.",
          'Do not guess your own green by default — it may be their black.',
          'Tap END TURN after each round, then swap roles.',
        ],
      },
      {
        heading: 'WIN OR LOSE',
        lines: [
          'Find all 15 before 0 turns: you win.',
          'Guess an assassin, or run out of turns: you lose.',
        ],
      },
      {
        heading: 'NEXT GAME',
        lines: [
          'Lay out new words, pick a new board character, tap NEW BOARD.',
          'On two phones, tell your partner the new character.',
        ],
      },
    ],
  },
}

function RulesPage({ rulesMode, onBack, onPlay }) {
  const rules = RULES[rulesMode]
  return (
    <div>
      <button
        type="button"
        className="btn btn-outline-dark btn-lg rounded-0 py-3 w-100"
        onClick={onBack}
      >
        &lt; RULES
      </button>
      <h2 className="fw-bold mt-3">{rules.title} RULES</h2>
      {rules.sections.map((section) => (
        <div key={section.heading} className="mt-4">
          <p className="mb-2 fw-bold">{section.heading}</p>
          <ul className="list-group rounded-0">
            {section.lines.map((line) => (
              <li key={line} className="list-group-item border-dark">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-dark btn-lg w-100 rounded-0 py-3 mt-4"
        onClick={onPlay}
      >
        PLAY {rules.title}
      </button>
    </div>
  )
}

function KeyGrid({ cells }) {
  return (
    <div className="row row-cols-5 g-2">
      {cells.map((cell, i) => (
        <div className="col" key={i}>
          <div
            className={`ratio ratio-1x1 border border-dark ${cell.style}`}
            style={cell.bg ? { backgroundColor: cell.bg } : undefined}
          >
            <span className="d-flex align-items-center justify-content-center fs-4 fw-bold">
              {cell.label}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

export default function App() {
  const [restored] = useState(readBoardUrl)
  const [screen, setScreen] = useState(restored ? 'board' : 'home')
  const [mode, setMode] = useState('duel')
  const [starter, setStarter] = useState(RED)
  const [assassins, setAssassins] = useState(1)
  const [turns, setTurns] = useState(DEFAULT_TURNS)
  const [myRole, setMyRole] = useState(RED)
  const [duoSide, setDuoSide] = useState('A')
  const [firstSide, setFirstSide] = useState('A')
  const [onePhone, setOnePhone] = useState(restored?.onePhone ?? false)
  const [payload, setPayload] = useState(restored?.payload ?? null)
  const [code, setCode] = useState(restored?.code ?? '')
  const [joinInput, setJoinInput] = useState('')
  const [joinPayload, setJoinPayload] = useState(null)
  const [error, setError] = useState('')
  const [role, setRole] = useState(restored?.role ?? RED)
  const [revealed, setRevealed] = useState(false)
  const [boardPick, setBoardPick] = useState(FIRST_BOARD + 1)
  const [turnsLeft, setTurnsLeft] = useState(restored?.payload.turns ?? DEFAULT_TURNS)
  const [rulesMode, setRulesMode] = useState('duel')

  const layout = useMemo(() => {
    if (!payload) return null
    const boardSeed = deriveBoardSeed(payload.seed, payload.board)
    if (payload.mode === 'duo') {
      return generateDuoLayout({ seed: boardSeed, assassins: payload.assassins })
    }
    return generateLayout({
      seed: boardSeed,
      starter: payload.starter,
      assassins: payload.assassins,
    })
  }, [payload])

  const view = useMemo(() => {
    if (!layout) return null
    if (payload.mode === 'solo') return layout // spymaster sees the full key
    if (payload.mode === 'duo') return deriveDuoView(layout, role)
    return deriveView(layout, role)
  }, [layout, payload, role])

  // Never leave a key on screen when the app loses focus.
  useEffect(() => {
    if (screen !== 'board') return undefined
    const hide = () => setRevealed(false)
    const onVisibility = () => {
      if (document.hidden) hide()
    }
    window.addEventListener('blur', hide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [screen])

  function startBoard(nextPayload, nextCode, nextRole, isOnePhone) {
    setPayload(nextPayload)
    setCode(nextCode)
    setRole(nextRole)
    setOnePhone(isOnePhone)
    setTurnsLeft(nextPayload.turns)
    setBoardPick((nextPayload.board + 1) % 32)
    writeBoardUrl(nextCode, nextRole, isOnePhone)
    setRevealed(false)
    setError('')
    setScreen('board')
  }

  function handleGenerate() {
    const solo = mode === 'solo'
    const duo = mode === 'duo'
    const nextPayload = {
      mode,
      seed: randomBaseSeed(),
      assassins,
      // Duo stores sides in the team fields: RED field = side A.
      starter: duo ? (firstSide === 'A' ? RED : BLUE) : starter,
      creator: duo ? (duoSide === 'A' ? RED : BLUE) : solo ? starter : myRole,
      turns: solo || duo ? turns : DEFAULT_TURNS,
      board: FIRST_BOARD,
    }
    startBoard(
      nextPayload,
      encodeShareCode(nextPayload),
      duo ? duoSide : solo ? starter : myRole,
      solo ? false : onePhone,
    )
  }

  function handleJoinSubmit(event) {
    event.preventDefault()
    try {
      const decoded = decodeShareCode(joinInput)
      setJoinPayload(decoded)
      setError('')
      setScreen('confirm')
    } catch (err) {
      setJoinPayload(null)
      setError(err.message.toUpperCase())
    }
  }

  function handleJoinOpen() {
    const formatted = encodeShareCode(joinPayload)
    // Solo keys transfer the spymaster view; partners get the other side.
    let joinRole = partnerRole(joinPayload)
    if (joinPayload.mode === 'solo') joinRole = joinPayload.creator
    if (joinPayload.mode === 'duo') joinRole = joinRole === RED ? 'A' : 'B'
    startBoard(joinPayload, formatted, joinRole, false)
  }

  function handleNewBoard(event) {
    event.preventDefault()
    const nextPayload = { ...payload, board: boardPick }
    startBoard(nextPayload, encodeShareCode(nextPayload), role, onePhone)
  }

  function handlePassPhone() {
    setRevealed(false)
    setScreen('pass')
  }

  function handleAcceptPass() {
    const next = payload?.mode === 'duo' ? (role === 'A' ? 'B' : 'A') : otherTeam(role)
    setRole(next)
    writeBoardUrl(code, next, onePhone)
    setRevealed(false)
    setScreen('board')
  }

  function openCreate(nextMode) {
    setMode(nextMode)
    if (nextMode === 'duo') {
      setAssassins(3)
      setTurns(DEFAULT_TURNS)
    }
    setScreen('create')
  }

  function openRules(nextMode) {
    setRulesMode(nextMode)
    setScreen('rule')
  }

  function leaveToHome() {
    setRevealed(false)
    clearBoardUrl()
    setPayload(null)
    setJoinPayload(null)
    setJoinInput('')
    setError('')
    setScreen('home')
  }

  const starterCount = (team) => (team === (payload?.starter ?? starter) ? 9 : 8)
  const inDuo = payload?.mode === 'duo'
  const nextRole = inDuo ? (role === 'A' ? 'B' : 'A') : otherTeam(role)
  const roleName = (r) => (inDuo ? `SIDE ${r}` : r)

  return (
    <div className="font-monospace text-uppercase bg-white text-dark min-vh-100">
      <div className="container-sm px-3 py-4">
        {screen === 'home' && (
          <div>
            <h1 className="display-5 fw-bold text-center mt-4">CODENAMES</h1>
            <p className="text-center fs-5">KEY CARD</p>
            <div className="d-grid gap-3 mt-5">
              <button
                type="button"
                className="btn btn-dark btn-lg rounded-0 py-3"
                onClick={() => openCreate('duel')}
              >
                DUEL
              </button>
              <button
                type="button"
                className="btn btn-dark btn-lg rounded-0 py-3"
                onClick={() => openCreate('solo')}
              >
                SOLO CO-OP
              </button>
              <button
                type="button"
                className="btn btn-dark btn-lg rounded-0 py-3"
                onClick={() => openCreate('duo')}
              >
                DUO CO-OP
              </button>
              <button
                type="button"
                className="btn btn-outline-dark btn-lg rounded-0 py-3"
                onClick={() => setScreen('join')}
              >
                JOIN WITH CODE
              </button>
              <button
                type="button"
                className="btn btn-outline-dark btn-lg rounded-0 py-3"
                onClick={() => setScreen('rules')}
              >
                RULES
              </button>
            </div>
          </div>
        )}

        {screen === 'rules' && (
          <div>
            <button
              type="button"
              className="btn btn-outline-dark btn-lg rounded-0 py-3 w-100"
              onClick={() => setScreen('home')}
            >
              &lt; BACK
            </button>
            <h2 className="fw-bold mt-3">RULES</h2>
            <div className="d-grid gap-3 mt-4">
              <button
                type="button"
                className="btn btn-dark btn-lg rounded-0 py-3"
                onClick={() => openRules('duel')}
              >
                DUEL
              </button>
              <button
                type="button"
                className="btn btn-dark btn-lg rounded-0 py-3"
                onClick={() => openRules('solo')}
              >
                SOLO CO-OP
              </button>
              <button
                type="button"
                className="btn btn-dark btn-lg rounded-0 py-3"
                onClick={() => openRules('duo')}
              >
                DUO CO-OP
              </button>
            </div>
          </div>
        )}

        {screen === 'rule' && (
          <RulesPage
            rulesMode={rulesMode}
            onBack={() => setScreen('rules')}
            onPlay={() => openCreate(rulesMode)}
          />
        )}

        {screen === 'create' && (
          <div>
            <button
              type="button"
              className="btn btn-outline-dark btn-lg rounded-0 py-3 w-100"
              onClick={() => setScreen('home')}
            >
              &lt; BACK
            </button>
            <h2 className="fw-bold mt-3">NEW {MODE_LABEL[mode]}</h2>

            {mode === 'duo' && (
              <div>
                <p className="mt-4 mb-2">FIRST TO GIVE A CLUE</p>
                <div className="row g-2">
                  <div className="col-6">
                    <button
                      type="button"
                      className={teamButtonClass(firstSide === 'A')}
                      onClick={() => setFirstSide('A')}
                    >
                      SIDE A
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      className={teamButtonClass(firstSide === 'B')}
                      onClick={() => setFirstSide('B')}
                    >
                      SIDE B
                    </button>
                  </div>
                </div>
              </div>
            )}

            {mode !== 'duo' && (
              <p className="mt-4 mb-2">
                {mode === 'solo' ? 'TARGET TEAM (HAS 9 AGENTS)' : 'STARTING TEAM (HAS 9 AGENTS)'}
              </p>
            )}
            {mode !== 'duo' && (
              <div className="row g-2">
                <div className="col-6">
                  <button
                    type="button"
                    className={teamButtonClass(starter === RED)}
                    onClick={() => setStarter(RED)}
                  >
                    {mode === 'solo' ? 'RED' : 'RED STARTS'}
                  </button>
                </div>
                <div className="col-6">
                  <button
                    type="button"
                    className={teamButtonClass(starter === BLUE)}
                    onClick={() => setStarter(BLUE)}
                  >
                    {mode === 'solo' ? 'BLUE' : 'BLUE STARTS'}
                  </button>
                </div>
              </div>
            )}

            <p className="mt-4 mb-2">{mode === 'duo' ? 'ASSASSINS PER SIDE' : 'ASSASSINS'}</p>
            <div className="input-group input-group-lg">
              <button
                type="button"
                className="btn btn-outline-dark rounded-0 px-4"
                onClick={() => setAssassins(Math.max(1, assassins - 1))}
                aria-label="Fewer assassins"
              >
                -
              </button>
              <span className="input-group-text bg-white text-dark border-dark rounded-0 flex-grow-1 justify-content-center fs-4">
                {assassins}
              </span>
              <button
                type="button"
                className="btn btn-outline-dark rounded-0 px-4"
                onClick={() => setAssassins(Math.min(5, assassins + 1))}
                aria-label="More assassins"
              >
                +
              </button>
            </div>

            {mode !== 'solo' && (
              <div>
                <p className="mt-4 mb-2">PHONES</p>
                <div className="row g-2">
                  <div className="col-6">
                    <button
                      type="button"
                      className={teamButtonClass(!onePhone)}
                      onClick={() => setOnePhone(false)}
                    >
                      TWO PHONES
                    </button>
                  </div>
                  <div className="col-6">
                    <button
                      type="button"
                      className={teamButtonClass(onePhone)}
                      onClick={() => setOnePhone(true)}
                    >
                      ONE PHONE
                    </button>
                  </div>
                </div>

                <p className="mt-4 mb-2">{onePhone ? 'FIRST TO LOOK' : 'I AM'}</p>
                {mode === 'duo' ? (
                  <div className="row g-2">
                    <div className="col-6">
                      <button
                        type="button"
                        className={teamButtonClass(duoSide === 'A')}
                        onClick={() => setDuoSide('A')}
                      >
                        SIDE A
                      </button>
                    </div>
                    <div className="col-6">
                      <button
                        type="button"
                        className={teamButtonClass(duoSide === 'B')}
                        onClick={() => setDuoSide('B')}
                      >
                        SIDE B
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="row g-2">
                    <div className="col-6">
                      <button
                        type="button"
                        className={teamButtonClass(myRole === RED)}
                        onClick={() => setMyRole(RED)}
                      >
                        RED
                      </button>
                    </div>
                    <div className="col-6">
                      <button
                        type="button"
                        className={teamButtonClass(myRole === BLUE)}
                        onClick={() => setMyRole(BLUE)}
                      >
                        BLUE
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {mode !== 'duel' && (
              <div>
                <p className="mt-4 mb-2">
                  {mode === 'duo' ? 'TURNS TO FIND ALL 15' : 'TURNS TO FIND ALL 9'}
                </p>
                <div className="input-group input-group-lg">
                  <button
                    type="button"
                    className="btn btn-outline-dark rounded-0 px-4"
                    onClick={() => setTurns(Math.max(MIN_TURNS, turns - 1))}
                    aria-label="Fewer turns"
                  >
                    -
                  </button>
                  <span className="input-group-text bg-white text-dark border-dark rounded-0 flex-grow-1 justify-content-center fs-4">
                    {turns}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline-dark rounded-0 px-4"
                    onClick={() => setTurns(Math.min(MAX_TURNS, turns + 1))}
                    aria-label="More turns"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-dark btn-lg w-100 rounded-0 py-3 mt-5"
              onClick={handleGenerate}
            >
              GENERATE KEY
            </button>
          </div>
        )}

        {screen === 'join' && (
          <div>
            <button
              type="button"
              className="btn btn-outline-dark btn-lg rounded-0 py-3 w-100"
              onClick={() => setScreen('home')}
            >
              &lt; BACK
            </button>
            <h2 className="fw-bold mt-3">JOIN GAME</h2>
            <form onSubmit={handleJoinSubmit}>
              <label className="mt-4 mb-2 d-block" htmlFor="join-code">
                ENTER PARTNER CODE
              </label>
              <input
                id="join-code"
                className="form-control form-control-lg rounded-0 border-dark text-center fs-3"
                value={joinInput}
                onChange={(event) => setJoinInput(event.target.value.toUpperCase())}
                placeholder="XXXX-XXXXX"
                autoCapitalize="characters"
                autoCorrect="off"
                maxLength={10}
              />
              {error && (
                <div className="alert alert-secondary border-dark rounded-0 mt-3">
                  {error}
                </div>
              )}
              <button
                type="submit"
                className="btn btn-dark btn-lg w-100 rounded-0 py-3 mt-4"
              >
                JOIN
              </button>
            </form>
          </div>
        )}

        {screen === 'confirm' && joinPayload && (
          <div>
            <h2 className="fw-bold mt-3">CHECK GAME</h2>
            <ul className="list-group rounded-0 mt-4">
              <li className="list-group-item border-dark">MODE: {MODE_LABEL[joinPayload.mode]}</li>
              {joinPayload.mode === 'solo' ? (
                <li className="list-group-item border-dark">
                  TARGET: {joinPayload.starter} (9 AGENTS)
                </li>
              ) : joinPayload.mode === 'duo' ? (
                <li className="list-group-item border-dark">
                  FIRST CLUE: SIDE {joinPayload.starter === RED ? 'A' : 'B'}
                </li>
              ) : (
                <li className="list-group-item border-dark">
                  {joinPayload.starter} STARTS (9 AGENTS)
                </li>
              )}
              <li className="list-group-item border-dark">
                {joinPayload.mode === 'duo' ? 'ASSASSINS PER SIDE' : 'ASSASSINS'}:{' '}
                {joinPayload.assassins}
              </li>
              {joinPayload.mode !== 'duel' && (
                <li className="list-group-item border-dark">TURNS: {joinPayload.turns}</li>
              )}
              <li className="list-group-item border-dark">
                BOARD CHARACTER: {boardChar(joinPayload.board)}
              </li>
              {joinPayload.mode !== 'solo' && (
                <li className="list-group-item border-dark">
                  YOU ARE:{' '}
                  {joinPayload.mode === 'duo'
                    ? `SIDE ${partnerRole(joinPayload) === RED ? 'A' : 'B'}`
                    : partnerRole(joinPayload)}
                </li>
              )}
            </ul>
            <p className="mt-3">
              {joinPayload.mode === 'solo'
                ? 'SPYMASTER ONLY. DO NOT OPEN IF YOU ARE GUESSING.'
                : 'IF THIS DOES NOT MATCH YOUR PARTNER, DO NOT OPEN THE KEY.'}
            </p>
            <button
              type="button"
              className="btn btn-dark btn-lg w-100 rounded-0 py-3 mt-3"
              onClick={handleJoinOpen}
            >
              OPEN MY KEY
            </button>
            <button
              type="button"
              className="btn btn-outline-dark btn-lg w-100 rounded-0 py-3 mt-3"
              onClick={() => setScreen('join')}
            >
              RE-ENTER CODE
            </button>
          </div>
        )}

        {screen === 'pass' && (
          <div className="text-center">
            <h2 className="fw-bold mt-5">PASS THE PHONE</h2>
            <p className="fs-5 mt-3">NEXT: {roleName(nextRole)}</p>
            <button
              type="button"
              className="btn btn-dark btn-lg w-100 rounded-0 py-3 mt-4"
              onClick={handleAcceptPass}
            >
              I AM {roleName(nextRole)} - CONTINUE
            </button>
          </div>
        )}

        {screen === 'board' && payload && view && (
          <div>
            <div className="d-flex justify-content-between align-items-center">
              <h2 className="fw-bold m-0">{MODE_LABEL[payload.mode]}</h2>
              <span
                className={`badge rounded-0 fs-6 ${
                  inDuo ? 'bg-dark' : role === RED ? 'bg-danger' : 'bg-primary'
                }`}
              >
                {payload.mode === 'solo'
                  ? `TARGET: ${role}`
                  : `YOU: ${roleName(role)}`}
              </span>
            </div>
            {payload.mode === 'duo' ? (
              <p className="mt-2 mb-0">
                TARGETS 15 · ASSASSINS {payload.assassins} PER SIDE · TURNS LEFT{' '}
                {turnsLeft} · BOARD {boardChar(payload.board)}
              </p>
            ) : payload.mode === 'solo' ? (
              <p className="mt-2 mb-0">
                TARGETS 9 · DECOYS 8 · ASSASSINS {payload.assassins} · TURNS LEFT{' '}
                {turnsLeft} · BOARD {boardChar(payload.board)}
              </p>
            ) : (
              <p className="mt-2 mb-0">
                RED {starterCount(RED)} · BLUE {starterCount(BLUE)} · ASSASSINS{' '}
                {payload.assassins} · BOARD {boardChar(payload.board)}
              </p>
            )}

            {payload.mode !== 'solo' && !onePhone && (
              <div className="border border-dark p-3 mt-3 text-center">
                <div>PARTNER CODE</div>
                <div className="fs-2 fw-bold">{code}</div>
                <div>PARTNER: JOIN WITH CODE</div>
              </div>
            )}

            <div className="mt-3">
              <KeyGrid
                cells={view.map((cell) => ({
                  label: '',
                  style: revealed ? CELL_STYLE[cell] : 'bg-white text-dark',
                  bg: revealed && cell === 'N' ? BYSTANDER_BROWN : undefined,
                }))}
              />
              <button
                type="button"
                className="btn btn-dark btn-lg w-100 rounded-0 py-4 mt-3"
                onClick={() => setRevealed((prev) => !prev)}
                aria-pressed={revealed}
              >
                {revealed ? 'HIDE KEY' : 'SHOW KEY'}
              </button>
            </div>

            <div className="d-grid gap-2 mt-4">
              {payload.mode !== 'duel' && (
                <button
                  type="button"
                  className="btn btn-outline-dark btn-lg rounded-0 py-3"
                  onClick={() => setTurnsLeft(Math.max(0, turnsLeft - 1))}
                  disabled={turnsLeft === 0}
                >
                  END TURN ({turnsLeft} LEFT)
                </button>
              )}
              {onePhone && payload.mode !== 'solo' && (
                <button
                  type="button"
                  className="btn btn-dark btn-lg rounded-0 py-3"
                  onClick={handlePassPhone}
                >
                  PASS PHONE TO {roleName(nextRole)}
                </button>
              )}
              <form onSubmit={handleNewBoard}>
                <div className="d-flex gap-2">
                  <select
                    className="form-select form-select-lg rounded-0 border-dark text-center"
                    style={{ maxWidth: '6rem' }}
                    value={boardChar(boardPick)}
                    onChange={(event) => setBoardPick(normalizeBoardChar(event.target.value))}
                    aria-label="NEW BOARD CHARACTER"
                  >
                    {Array.from({ length: 32 }, (_, i) => boardChar(i)).map((char) => (
                      <option key={char} value={char}>
                        {char}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="btn btn-outline-dark btn-lg rounded-0 py-3 flex-grow-1"
                  >
                    NEW BOARD
                  </button>
                </div>
              </form>
              <button
                type="button"
                className="btn btn-outline-dark btn-lg rounded-0 py-3"
                onClick={leaveToHome}
              >
                LEAVE GAME
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
