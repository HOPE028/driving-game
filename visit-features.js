// These are the only project-driven UI changes. Never render remote HTML,
// flag payloads, survey text or free-form fields on the game page.
const driveFlag = 'velocity-drive-label'

export function startFeatures(client, document, allowed) {
  const label = document.getElementById('driveLabel')
  const survey = document.getElementById('visitSurvey')
  const thanks = document.getElementById('visitThanks')
  let stopped = false, unsubscribe
  const available = () => !stopped && allowed()

  function flagsReady(keys) {
    if (!available()) return
    // Reading a flag emits its standard experiment exposure event.
    const variant = keys.includes(driveFlag) && client.getFeatureFlag(driveFlag)
    label.textContent = variant === 'test' ? 'Start' : 'Drive'
  }

  function surveysReady(surveys) {
    if (!available()) return
    const match = surveys.find(s => s.type === 'api' && s.questions?.length === 1 &&
      s.questions[0].type === 'rating' && s.questions[0].scale === 5 &&
      s.questions[0].question === 'How would you rate Velocity?')
    if (!match) return
    const fields = {surveyId:match.id, iteration:match.current_iteration}
    let shown = false, finished = false
    survey.hidden = false
    // Translate the names only in before_send to avoid implicit SDK survey
    // person-property updates before the privacy filter runs.
    survey.ontoggle = () => {
      if (!available() || !survey.open || shown || finished) return
      shown = true
      client.capture('rating_shown', fields)
    }
    const buttons = [...survey.querySelectorAll('button')]
    survey.onclick = e => {
      const i = buttons.indexOf(e.target)
      if (!available() || finished || !survey.open || i < 0) return
      finished = true
      survey.hidden = true
      if (i === 5) client.capture('rating_dismissed', fields)
      else {
        client.capture('rating_sent', {...fields, questionId:match.questions[0].id,
          rating:i+1, submissionId:crypto.randomUUID()})
        thanks.hidden = false
      }
    }
  }

  try { unsubscribe = client.onFeatureFlags(flagsReady) } catch { /* Flags unavailable. */ }
  try { client.getActiveMatchingSurveys(surveysReady) } catch { /* Surveys unavailable. */ }
  return () => {
    stopped = true
    label.textContent = 'Drive'
    survey.hidden = thanks.hidden = true
    survey.onclick = survey.ontoggle = null
    survey.open = false
    unsubscribe?.()
  }
}
