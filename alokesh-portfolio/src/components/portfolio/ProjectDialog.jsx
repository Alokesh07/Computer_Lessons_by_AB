import { useEffect, useRef } from "react";
import { ArrowUpRight, X } from "lucide-react";

export default function ProjectDialog({ project, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!project) return undefined;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [project]);

  if (!project) return null;

  return (
    <dialog
      aria-labelledby="project-dialog-title"
      className="project-dialog-backdrop"
      onCancel={(cancelEvent) => {
        cancelEvent.preventDefault();
        onClose();
      }}
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget) onClose();
      }}
      ref={dialogRef}
    >
      <section className="project-dialog">
        <button aria-label="Close project details" autoFocus className="dialog-close" onClick={onClose} type="button"><X size={19} /></button>
        <p className="eyebrow">CASE STUDY / {project.number}</p>
        <h2 id="project-dialog-title">{project.title}</h2>
        <p>{project.detail}</p>
        <div className="tag-list">{project.stack.map((item) => <span key={item}>{item}</span>)}</div>
        <a className="button button-primary" href="#contact" onClick={onClose}>DISCUSS A SIMILAR BUILD <ArrowUpRight size={15} /></a>
      </section>
    </dialog>
  );
}
