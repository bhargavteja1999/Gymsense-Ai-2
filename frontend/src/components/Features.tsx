const STEPS: { title: string; text: string }[] = [
  {
    title: 'Pick an exercise',
    text: 'Choose a squat, push-up or bicep curl. Each one has its own joint-angle form rules.',
  },
  {
    title: 'Start your camera',
    text: 'MoveNet on TensorFlow.js tracks 17 body keypoints on your own device. No camera? Use demo mode.',
  },
  {
    title: 'Get live feedback',
    text: 'Complete reps are counted, every frame adds to a form score out of 100, and short cues tell you what to fix.',
  },
]

export function Features() {
  return (
    <section id="how-it-works" className="section section-tinted" tabIndex={-1} aria-labelledby="features-title">
      <div className="container">
        <div className="section-head">
          <h2 id="features-title">How it works</h2>
          <p className="section-lede">No wearables and nothing to install. Three steps from webcam to feedback.</p>
        </div>

        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="step">
              <span className="step-number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
