import React, { useEffect } from 'react';
import { Check, Copy, Download, ExternalLink, Globe, Mail, X } from 'lucide-react';
import { getProjectHighlight } from '../data/projectHighlights';
import type { CertificationBadge, ProfileData, ProjectRepo } from '../types/portfolio';
import { resolveLocalPreviewPath, shouldDisplayPreviewImage } from '../lib/repoPreviews';

interface QuickReadModalProps {
  profile: ProfileData;
  projects: ProjectRepo[];
  certifications: CertificationBadge[];
  contactEmail: string;
  emailCopied: boolean;
  onCopyEmail: () => void;
  onDownloadCv: () => void;
  onInspectProject: (repo: ProjectRepo) => void;
  onClose: () => void;
}

export const QuickReadModal: React.FC<QuickReadModalProps> = ({
  profile,
  projects,
  certifications,
  contactEmail,
  emailCopied,
  onCopyEmail,
  onDownloadCv,
  onInspectProject,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const githubLink = profile.contact.find((c) => c.label.toLowerCase() === 'github')?.href;
  const linkedinLink = profile.contact.find((c) => c.label.toLowerCase() === 'linkedin')?.href;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f0a07]/82 backdrop-blur-[2px] p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Quick-Read Resume"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="dnd-dialogue-pop relative flex flex-col w-full max-w-4xl max-h-[90vh] bg-[#1e1510] border-[3px] border-[#d8ae56] text-[#faf0d8] overflow-hidden"
        style={{
          boxShadow:
            'inset 0 0 0 2px rgba(255, 240, 186, 0.12), 0 18px 40px rgba(4, 2, 1, 0.72)',
        }}
      >
        {/* Sticky Top Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b-2 border-[#6e5028]/85 bg-[#281b13] shrink-0">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#f2ca83] mb-1">
              Quick Read · {profile.availability}
            </p>
            <h2 className="dnd-pixel-text text-2xl sm:text-[28px] font-bold text-[#fff4d4] leading-tight">
              {profile.fullName}
            </h2>
            <p className="font-mono text-xs text-[#e5d2ac] mt-0.5">
              {profile.title} · {profile.location}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick-read resume"
            className="inline-flex items-center justify-center w-8 h-8 text-[#e8d6ad] hover:text-[#ffffff] hover:bg-[#3a281d] cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-b border-[#6e5028]/60 bg-[#221710] shrink-0">
          <button
            type="button"
            onClick={onDownloadCv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2e6338] border border-[#7ad46b] text-[#f4fced] font-mono text-[11px] font-semibold cursor-pointer hover:bg-[#3a7a46] whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download CV PDF</span>
          </button>
          <button
            type="button"
            onClick={onCopyEmail}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#36271c] border border-[#b99352] text-[#faf0d8] font-mono text-[11px] cursor-pointer hover:bg-[#463325] whitespace-nowrap transition-colors"
          >
            {emailCopied ? (
              <Check className="w-3.5 h-3.5 text-[#8be05a]" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#f2ca83]" aria-hidden="true" />
            )}
            <span>{emailCopied ? 'Copied!' : contactEmail}</span>
          </button>
          {githubLink && (
            <a
              href={githubLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2b1f16] border border-[#8f6c3a] text-[#f0dfc0] font-mono text-[11px] hover:bg-[#3a2a1e] whitespace-nowrap transition-colors"
            >
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
              <span>GitHub</span>
            </a>
          )}
          {linkedinLink && (
            <a
              href={linkedinLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2b1f16] border border-[#8f6c3a] text-[#f0dfc0] font-mono text-[11px] hover:bg-[#3a2a1e] whitespace-nowrap transition-colors"
            >
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
              <span>LinkedIn</span>
            </a>
          )}
          <a
            href={`mailto:${contactEmail}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2b1f16] border border-[#8f6c3a] text-[#f0dfc0] font-mono text-[11px] hover:bg-[#3a2a1e] whitespace-nowrap transition-colors"
          >
            <Mail className="w-3 h-3" aria-hidden="true" />
            <span>Email</span>
          </a>
        </div>

        {/* Scrollable Resume Body */}
        <div className="overflow-y-auto px-5 py-5 space-y-6">
          {/* Summary */}
          <section aria-labelledby="qr-summary">
            <h3
              id="qr-summary"
              className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2ca83] mb-2"
            >
              Summary
            </h3>
            <p className="font-mono text-[13px] leading-relaxed text-[#f3e6cc] max-w-3xl">
              {profile.bio} {profile.focus}
            </p>
          </section>

          {/* Skills + Education Two-Column */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-[#6e5028]/50">
            <section aria-labelledby="qr-skills">
              <h3
                id="qr-skills"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2ca83] mb-2.5"
              >
                Core Skills
              </h3>
              <div className="space-y-2.5">
                {profile.skillGroups.map((group) => (
                  <div key={group.category}>
                    <p className="font-mono text-[11px] font-semibold text-[#ffe899]">
                      {group.category}
                    </p>
                    <p className="font-mono text-[12px] text-[#e5d2ac] leading-relaxed">
                      {group.items.join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section aria-labelledby="qr-experience">
              <h3
                id="qr-experience"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2ca83] mb-2.5"
              >
                Education & Focus
              </h3>
              <div className="space-y-3">
                {profile.experience.map((exp) => (
                  <div key={`${exp.role}-${exp.org}`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-mono text-[12px] font-semibold text-[#fff2d2]">
                        {exp.role}
                      </p>
                      <span className="font-mono text-[10px] text-[#cfb589] whitespace-nowrap">
                        {exp.period}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#f2ca83]">{exp.org}</p>
                    <p className="font-mono text-[11.5px] text-[#e2cfa9] leading-snug mt-0.5">
                      {exp.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Selected Projects */}
          <section
            aria-labelledby="qr-projects"
            className="pt-3 border-t border-[#6e5028]/50"
          >
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <h3
                id="qr-projects"
                className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2ca83]"
              >
                Projects ({projects.length})
              </h3>
              <span className="font-mono text-[10px] text-[#c9ae80]">
                Click any project to inspect its 3D quest card
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {projects.map((repo) => {
                const highlight = getProjectHighlight(repo.name);
                const liveUrl =
                  repo.homepage && /^https?:\/\//i.test(repo.homepage) ? repo.homepage : null;
                const localPreview = shouldDisplayPreviewImage(repo)
                  ? resolveLocalPreviewPath(repo)
                  : null;
                return (
                  <div
                    key={repo.name}
                    className="flex flex-col justify-between p-3 bg-[#261a12] border border-[#7c5a2c]/80"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onInspectProject(repo);
                          }}
                          className="dnd-pixel-text text-lg font-bold text-[#ffe899] hover:text-[#ffffff] hover:underline cursor-pointer text-left leading-tight"
                        >
                          {repo.name}
                        </button>
                        <span className="font-mono text-[10px] uppercase text-[#cfb589] shrink-0">
                          {repo.language || 'Source'}
                        </span>
                      </div>
                      <div className="aspect-[16/9] w-full mb-2 overflow-hidden border border-[#5d4221] bg-[#160f0a]">
                        {localPreview ? (
                          <img
                            src={localPreview}
                            alt={`${repo.name} preview`}
                            className="w-full h-full object-cover object-top"
                            decoding="async"
                          />
                        ) : (
                          <div className="w-full h-full p-2.5 flex flex-col justify-between bg-[#1e140e]">
                            <span className="font-mono text-[8.5px] uppercase tracking-wider text-[#f2ca83]">
                              {repo.language || 'Source'} · {repo.license || 'GitHub'}
                            </span>
                            <p className="dnd-pixel-text text-lg font-bold text-[#faf0da] leading-tight truncate">
                              {repo.name}
                            </p>
                            <p className="font-mono text-[8.5px] uppercase tracking-wider text-[#b99352]">
                              Preview soon
                            </p>
                          </div>
                        )}
                      </div>
                      <p className="font-mono text-[11.5px] leading-snug text-[#ecd9b4] mb-1.5">
                        {repo.description || 'Public repository on GitHub.'}
                      </p>
                      {highlight && (
                        <ul className="space-y-1 mb-2">
                          {highlight.bullets.slice(0, 2).map((b) => (
                            <li
                              key={b}
                              className="font-mono text-[10.5px] leading-snug text-[#d6c098] flex gap-1.5"
                            >
                              <span className="text-[#9ee85a] shrink-0" aria-hidden="true">
                                -
                              </span>
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#5d4221]/60">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onInspectProject(repo);
                        }}
                        className="font-mono text-[10.5px] font-semibold text-[#9ee85a] hover:underline cursor-pointer"
                      >
                        3D Quest Card
                      </button>
                      <a
                        href={repo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#e5d2ac] hover:text-[#ffffff]"
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        <span>GitHub</span>
                      </a>
                      {liveUrl && (
                        <a
                          href={liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#ffe899] hover:text-[#ffffff]"
                        >
                          <Globe className="w-3 h-3" aria-hidden="true" />
                          <span>Live Site</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Planned Certifications (explicitly labeled placeholder slots) */}
          <section
            aria-labelledby="qr-certs"
            className="pt-3 border-t border-[#6e5028]/50"
          >
            <h3
              id="qr-certs"
              className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#f2ca83] mb-2"
            >
              Certifications (Planned Slots)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {certifications.map((cert) => (
                <div
                  key={cert.id}
                  className="px-3 py-2 bg-[#231811] border border-dashed border-[#8a6a3b]/70"
                >
                  <p className="font-mono text-[11.5px] font-semibold text-[#f3e4c5]">
                    {cert.title}
                  </p>
                  <p className="font-mono text-[10px] text-[#cfb589]">
                    {cert.issuer} · Placeholder until earned
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
