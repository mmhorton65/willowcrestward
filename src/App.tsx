import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { organizations, type Organization } from './data/organizations'
import { sampleNeighbors, type NeighborTrivia } from './data/neighbors'
import './App.css'

function getOrganizationId() {
  const match = window.location.pathname.match(/^\/organization\/([^/]+)\/?$/)
  return match ? decodeURIComponent(match[1]) : null
}

function Header({ onHome }: { onHome: () => void }) {
  return <header className="site-header">
    <button className="brand" type="button" onClick={onHome} aria-label="Willow Crest Ward">
      <span className="brand-mark" aria-hidden="true">w</span><span>Willow Crest</span>
    </button>
    <span className="header-note">Church of Jesus Christ of Latter-day Saints</span>
  </header>
}

function HomePage({ onSelect }: { onSelect: (organization: Organization) => void }) {
  return <main className="home-page">
    <section className="welcome" aria-labelledby="welcome-title">
      <p className="eyebrow">Welcome!</p>
      <h1 id="welcome-title">Willow Crest Ward</h1>
      <p className="welcome-copy">Quick links for what’s happening in our ward.</p>
    </section>
    <section className="directory" aria-labelledby="directory-title">
      <div className="section-heading"><h2 id="directory-title">Explore organizations</h2><span>{organizations.length} areas</span></div>
      <div className="organization-grid">
        {organizations.map((organization, index) => <button className="organization-card" key={organization.id} type="button"
          style={{ '--accent': organization.accentColor, '--delay': `${index * 70}ms` } as CSSProperties} onClick={() => onSelect(organization)}>
          <span className="card-icon" aria-hidden="true">{organization.icon}</span>
          <span className="card-category">{organization.category}</span>
          <strong>{organization.name}</strong>
          <span className="card-description">{organization.description}</span>
          <span className="card-arrow" aria-hidden="true">↗</span>
        </button>)}
      </div>
    </section>
  </main>
}

function DetailPage({ organization, onHome }: { organization: Organization; onHome: () => void }) {
  const [embedFailed, setEmbedFailed] = useState(false)
  return <main className="detail-page" style={{ '--accent': organization.accentColor } as CSSProperties}>
    <button className="back-button" type="button" onClick={onHome}>← <span>Back to home</span></button>
    <section className="detail-intro" aria-labelledby="detail-title">
      <span className="detail-icon" aria-hidden="true">{organization.icon}</span>
      <p className="eyebrow">{organization.category}</p>
      <h1 id="detail-title">{organization.name}</h1>
      <p>{organization.description}</p>
    </section>
    <section className="info-strip" aria-label="Organization details">
      <div><span>When</span><strong>{organization.meetingTime}</strong></div>
      <div><span>Where</span><strong>{organization.location}</strong></div>
    </section>
    <section className="document-section" aria-labelledby="document-title">
      <div className="section-heading"><h2 id="document-title">Latest details</h2><span>Live document</span></div>
      {embedFailed ? <div className="embed-fallback" role="status"><strong>This document is unavailable right now.</strong><p>Please check back soon for the latest information.</p></div> : <div className="document-frame">
        <iframe title={`${organization.name} latest details`} src={organization.googleDocUrl} onError={() => setEmbedFailed(true)} />
      </div>}
    </section>
  </main>
}

function PasswordGate({ mode, onUnlock }: { mode: 'game' | 'admin'; onUnlock: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const endpoint = mode === 'admin' ? '/api/neighbor-game-admin/login' : '/api/neighbor-game/login'
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (response.ok) onUnlock()
      else if (import.meta.env.DEV && mode === 'game' && password === 'welcome') onUnlock()
      else {
        const body = await response.json().catch(() => null) as { error?: string } | null
        setError(body?.error || 'This password was not accepted.')
      }
    } catch {
      if (import.meta.env.DEV && mode === 'game' && password === 'welcome') onUnlock()
      else setError('The game is unavailable right now. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="game-page"><section className="game-gate" aria-labelledby="gate-title">
    <p className="eyebrow">Ward neighbor game</p>
    <h1 id="gate-title">{mode === 'admin' ? 'Moderation' : 'Discover your neighbors'}</h1>
    <p>{mode === 'admin' ? 'Review new trivia submissions.' : 'Answer friendly questions and uncover something new.'}</p>
    <form className="password-form" onSubmit={submit}>
      <label htmlFor="game-password">Password</label>
      <input id="game-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Checking…' : 'Continue'}</button>
    </form>
  </section></main>
}

function SubmissionForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [questionType, setQuestionType] = useState<'fact' | 'identification'>('fact')
  const [displayName, setDisplayName] = useState('')
  const [organization, setOrganization] = useState('')
  const [prompt, setPrompt] = useState('')
  const [options, setOptions] = useState(['', '', ''])
  const [correctAnswer, setCorrectAnswer] = useState('')
  const [fact, setFact] = useState('')
  const [consent, setConsent] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoConsent, setPhotoConsent] = useState(false)
  const [status, setStatus] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    setSubmitting(true)
    setStatus('Submitting…')
    try {
      const formData = new FormData()
      formData.set('questionType', questionType)
      formData.set('displayName', displayName)
      formData.set('organization', organization)
      formData.set('prompt', prompt)
      options.forEach((option) => formData.append('answerOptions', option))
      formData.set('correctAnswer', questionType === 'identification' ? displayName : correctAnswer)
      formData.set('fact', fact)
      formData.set('consent', String(consent))
      if (questionType === 'identification') {
        if (photo) formData.set('photo', photo)
        formData.set('photoConsent', String(photoConsent))
      }

      const response = await fetch('/api/neighbor-game/submit', {
        method: 'POST',
        body: formData,
      })
      const responseBody = await response.json().catch(() => null) as { message?: string; error?: string } | null
      if (response.ok) {
        setStatus(responseBody?.message || 'Submitted for review.')
        setQuestionType('fact')
        setDisplayName('')
        setOrganization('')
        setPrompt('')
        setOptions(['', '', ''])
        setCorrectAnswer('')
        setFact('')
        setConsent(false)
        setPhoto(null)
        setPhotoConsent(false)
        form.reset()
        onSubmitted()
      } else setStatus(responseBody?.error || 'The submission could not be sent.')
    } catch {
      setStatus(import.meta.env.DEV
        ? 'Preview mode cannot save submissions. Use npm run preview with D1 and R2 bindings configured.'
        : 'The submission could not be sent. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return <section className="submission-panel" aria-labelledby="submit-title">
    <p className="eyebrow">{questionType === 'identification' ? 'Share a neighbor photo' : 'Share a friendly fact'}</p>
    <h2 id="submit-title">{questionType === 'identification' ? 'Name this neighbor' : 'Add your trivia'}</h2>
    <form className="trivia-form" onSubmit={submit}>
      <label>Question type<select value={questionType} onChange={(event) => setQuestionType(event.target.value === 'identification' ? 'identification' : 'fact')}><option value="fact">Friendly fact</option><option value="identification">Name this neighbor</option></select></label>
      <div className="form-grid"><label>{questionType === 'identification' ? 'Neighbor’s name' : 'Display name'}<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} required /></label>
      <label>Organization <span>(optional)</span><input value={organization} onChange={(event) => setOrganization(event.target.value)} maxLength={60} /></label></div>
      {questionType === 'fact' ? <label>Question<input value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={180} required /></label> : <p className="form-hint">Players will see “Who is this neighbor?” Your name must be one of the choices.</p>}
      <fieldset><legend>{questionType === 'identification' ? 'Name choices' : 'Answer choices'}</legend>{options.map((option, index) => <label key={index}>Choice {index + 1}<input value={option} onChange={(event) => setOptions((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} maxLength={100} required /></label>)}</fieldset>
      {questionType === 'fact' && <label>Correct answer<select value={correctAnswer} onChange={(event) => setCorrectAnswer(event.target.value)} required><option value="">Choose the answer</option>{options.filter(Boolean).map((option) => <option key={option} value={option}>{option}</option>)}</select></label>}
      <label>Friendly fact to reveal<textarea value={fact} onChange={(event) => setFact(event.target.value)} maxLength={240} rows={3} required /></label>
      {questionType === 'identification' && <>
        <label>Neighbor photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] || null)} required /></label>
        <p className="form-hint">Upload a JPEG, PNG, or WebP image up to 5 MB. Photos stay private until a moderator approves the submission.</p>
      </>}
      <label className="consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>I confirm this fact is appropriate to share publicly.</span></label>
      {questionType === 'identification' && <label className="consent"><input type="checkbox" checked={photoConsent} onChange={(event) => setPhotoConsent(event.target.checked)} required /><span>I have permission to share this photo in the neighbor game.</span></label>}
      {status && <p className="form-status" role="status">{status}</p>}
      <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit for review'}</button>
    </form>
  </section>
}

function NeighborGame({ onLogout }: { onLogout: () => void }) {
  const [neighbors, setNeighbors] = useState<NeighborTrivia[]>([])
  const [loading, setLoading] = useState(true)
  const [currentIndex, setCurrentIndex] = useState(() => {
    const saved = Number(localStorage.getItem('neighbor-game-index') || 0)
    return Number.isFinite(saved) ? saved : 0
  })
  const [selected, setSelected] = useState<string | null>(null)
  const [showSubmission, setShowSubmission] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/neighbor-game').then(async (response) => {
      if (!response.ok) throw new Error('Preview data')
      const body = await response.json() as { neighbors: NeighborTrivia[] }
      if (active) setNeighbors(body.neighbors)
    }).catch(() => { if (active) setNeighbors(sampleNeighbors) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => { localStorage.setItem('neighbor-game-index', String(currentIndex)) }, [currentIndex])

  const current = neighbors[currentIndex]
  const isComplete = neighbors.length > 0 && currentIndex >= neighbors.length
  const next = () => { setSelected(null); setCurrentIndex((index) => index + 1) }
  const reset = () => { setSelected(null); setCurrentIndex(0) }

  return <main className="game-page">
    <div className="game-toolbar"><span>{isComplete ? 'All discovered' : loading ? 'Loading' : `${currentIndex + 1} of ${neighbors.length}`}</span><div><button type="button" onClick={() => setShowSubmission((value) => !value)}>{showSubmission ? 'Return to game' : 'Add my trivia'}</button><button type="button" onClick={onLogout}>Exit</button></div></div>
    {showSubmission ? <SubmissionForm onSubmitted={() => undefined} /> : loading ? <p className="game-message">Loading neighbor facts…</p> : !neighbors.length ? <section className="game-empty"><p className="eyebrow">Be the first</p><h1>No neighbor trivia yet</h1><p>Add a friendly fact to begin the collection.</p><button className="primary-button" type="button" onClick={() => setShowSubmission(true)}>Add trivia</button></section> : isComplete ? <section className="game-complete"><p className="eyebrow">Finished</p><h1>You met {neighbors.length} neighbors</h1><p>There’s always another friendly detail to discover.</p><button className="primary-button" type="button" onClick={reset}>Play again</button></section> : <section className="question-card" aria-live="polite">
      {current.questionType === 'identification'
        ? <img className="neighbor-photo" src={current.photoUrl} alt="Neighbor to identify" />
        : <div className="neighbor-mark" aria-hidden="true">{current.displayName.slice(0, 1).toUpperCase()}</div>}
      {current.organization && <p className="card-category">{current.organization}</p>}
      {current.questionType === 'fact' && <p className="neighbor-name">About {current.displayName}</p>}
      <h2>{current.prompt}</h2>
      <div className="answer-grid">{current.answerOptions.map((option) => {
        const answered = selected !== null
        const isCorrect = option === current.correctAnswer
        const isSelected = option === selected
        return <button key={option} type="button" disabled={answered} className={`answer-button${answered && isCorrect ? ' is-correct' : ''}${answered && isSelected && !isCorrect ? ' is-wrong' : ''}`} onClick={() => setSelected(option)}><span>{option}</span><span aria-hidden="true">{answered && isCorrect ? '✓' : answered && isSelected ? '×' : '→'}</span></button>
      })}</div>
      {selected && <div className="fact-reveal"><p>{current.questionType === 'identification'
        ? `${selected === current.correctAnswer ? 'You found it!' : 'Now you know!'} This is ${current.correctAnswer}.`
        : selected === current.correctAnswer ? 'You found it.' : 'Now you know.'}</p><strong>{current.fact}</strong></div>}
      {selected && <button className="primary-button next-button" type="button" onClick={next}>{currentIndex === neighbors.length - 1 ? 'See results' : 'Next neighbor'}</button>}
    </section>}
  </main>
}

function AdminPage({ onLogout }: { onLogout: () => void }) {
  const [submissions, setSubmissions] = useState<Array<NeighborTrivia & { createdAt: string }>>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/neighbor-game-admin')
      if (!response.ok) throw new Error('Could not load submissions.')
      const body = await response.json() as { submissions: Array<NeighborTrivia & { createdAt: string }> }
      setSubmissions(body.submissions)
      setNotice('')
      return true
    } catch {
      setNotice('Could not load submissions. Please try again.')
      return false
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetch('/api/neighbor-game-admin').then(async (response) => {
      if (!response.ok) throw new Error('Could not load submissions.')
      return response.json() as Promise<{ submissions: Array<NeighborTrivia & { createdAt: string }> }>
    }).then((body) => {
      if (active) setSubmissions(body.submissions)
    }).catch(() => {
      if (active) setNotice('Could not load submissions. Please try again.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const review = async (id: string, status: 'approved' | 'rejected') => {
    try {
      const response = await fetch('/api/neighbor-game-admin/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      const body = await response.json().catch(() => null) as { error?: string } | null
      if (!response.ok) {
        setNotice(body?.error || 'The submission could not be reviewed.')
        return
      }
      if (await load()) setNotice(status === 'approved' ? 'Submission approved.' : 'Submission rejected.')
    } catch {
      setNotice('The submission could not be reviewed. Please try again.')
    }
  }

  return <main className="game-page"><div className="game-toolbar"><span>Moderator queue</span><button type="button" onClick={onLogout}>Exit</button></div>
    {notice && <p className="form-status" role="status">{notice}</p>}
    {loading ? <p className="game-message">Loading submissions…</p> : !submissions.length ? <section className="game-empty"><h1>Queue clear</h1><p>No trivia is waiting for review.</p></section> : <div className="moderation-list">{submissions.map((submission) => <article className="moderation-card" key={submission.id}>
      <p className="card-category">{submission.questionType === 'identification' ? 'Neighbor identification' : submission.organization || 'Neighbor'}</p><h2>{submission.displayName}</h2>
      {submission.photoUrl && <img className="neighbor-photo moderation-photo" src={submission.photoUrl} alt={`Pending photo for ${submission.displayName}`} />}
      {submission.questionType === 'identification' && <p><strong>Photo-use consent:</strong> {submission.photoConsent ? 'Confirmed' : 'Not confirmed'}</p>}
      <p><strong>Question:</strong> {submission.prompt}</p><p><strong>Answer choices:</strong> {submission.answerOptions.join(', ')}</p><p><strong>Correct answer:</strong> {submission.correctAnswer}</p><p><strong>Fact:</strong> {submission.fact}</p>
      <div className="moderation-actions"><button className="primary-button" type="button" onClick={() => review(submission.id, 'approved')}>Approve</button><button className="secondary-button" type="button" onClick={() => review(submission.id, 'rejected')}>Reject</button></div>
    </article>)}</div>}
  </main>
}

function App() {
  const [organizationId, setOrganizationId] = useState(getOrganizationId)
  const [, setRouteVersion] = useState(0)
  const [gameUnlocked, setGameUnlocked] = useState(false)
  const [adminUnlocked, setAdminUnlocked] = useState(false)

  useEffect(() => {
    const handlePopState = () => { setOrganizationId(getOrganizationId()); setRouteVersion((value) => value + 1) }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const goHome = () => { window.history.pushState({}, '', '/'); setOrganizationId(null); setRouteVersion((value) => value + 1); window.scrollTo(0, 0) }
  const selectOrganization = (organization: Organization) => { window.history.pushState({}, '', `/organization/${organization.id}`); setOrganizationId(organization.id); setRouteVersion((value) => value + 1); window.scrollTo(0, 0) }
  const organization = organizations.find((item) => item.id === organizationId)
  const isNeighborGame = window.location.pathname.startsWith('/neighbor-game')
  const isAdmin = window.location.pathname.startsWith('/neighbor-game/admin')

  useEffect(() => {
    if (isNeighborGame && !isAdmin) {
      fetch('/api/neighbor-game').then(async (response) => {
        if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
          const body = await response.json() as { authenticated?: boolean }
          if (body.authenticated) setGameUnlocked(true)
        }
      }).catch(() => undefined)
    }
    if (isAdmin) {
      fetch('/api/neighbor-game-admin').then(async (response) => {
        if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
          const body = await response.json() as { authenticated?: boolean }
          if (body.authenticated) setAdminUnlocked(true)
        }
      }).catch(() => undefined)
    }
  }, [isNeighborGame, isAdmin])

  const logout = async (admin = false) => {
    await fetch(admin ? '/api/neighbor-game-admin/logout' : '/api/neighbor-game/logout', { method: 'POST' })
    if (admin) setAdminUnlocked(false)
    else setGameUnlocked(false)
  }

  return <div className="app-shell"><Header onHome={goHome} />
    {isNeighborGame ? isAdmin ? adminUnlocked ? <AdminPage onLogout={() => logout(true)} /> : <PasswordGate mode="admin" onUnlock={() => setAdminUnlocked(true)} /> : gameUnlocked ? <NeighborGame onLogout={() => logout()} /> : <PasswordGate mode="game" onUnlock={() => setGameUnlocked(true)} /> : organization ? <DetailPage organization={organization} onHome={goHome} /> : <HomePage onSelect={selectOrganization} />}
    <footer className="site-footer"><span>Willow Crest Ward</span><span>Welcome!</span></footer>
  </div>
}

export default App
