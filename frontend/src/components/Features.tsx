const STEPS: { title: string; text: string }[] = [
  {
    title: 'Pick an exercise',
    text: 'Squat, push-up or bicep curl. One click opens the workout and turns on your camera.',
  },
  {
    title: 'Allow camera access',
    text: 'MoveNet tracks 17 body keypoints on your own device. Video never leaves your browser.',
  },
  {
    title: 'Get live feedback',
    text: 'Reps are counted, each frame feeds a form score out of 100, and short cues say what to fix.',
  },
]

export function Features() {
  return (
    <section id="how-it-works" className="section section-compact how" tabIndex={-1} aria-labelledby="features-title">
      <div className="container">
        <div className="how-panel how-inner">
          <div className="how-head">
            <p className="eyebrow">
              <span className="eyebrow-index">01</span> How it works
            </p>
            <h2 id="features-title">From webcam to feedback in three steps.</h2>
          </div>

          <ol className="steps">
            {STEPS.map((step, index) => (
              <li key={step.title} className="step">
                <span className="step-number" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
