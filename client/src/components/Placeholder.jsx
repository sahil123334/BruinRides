// Temporary stand-in for pages whose user story hasn't been built yet.
function Placeholder({ title, story, children }) {
  return (
    <section className="card">
      <h1>{title}</h1>
      {children}
      <p className="muted">Coming soon{story ? ` (${story})` : ''}.</p>
    </section>
  )
}

export default Placeholder
