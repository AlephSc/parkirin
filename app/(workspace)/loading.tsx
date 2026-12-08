export default function WorkspaceLoading() {
  return (
    <div className="skeleton-page" aria-busy="true" aria-label="Memuat halaman">
      <div className="sk sk-title" />
      <div className="sk sk-line" />
      <div className="sk-grid">
        <div className="sk sk-card" />
        <div className="sk sk-card" />
        <div className="sk sk-card" />
        <div className="sk sk-card" />
      </div>
      <div className="sk sk-table" />
    </div>
  );
}
