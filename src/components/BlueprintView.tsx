import { useState } from 'react';
import { Check, CheckCircle2, Copy, FileCode2, FolderGit2 } from 'lucide-react';
import {
  BLUEPRINT_FILES,
  PROJECT_MODULES,
  ROADMAP_PHASES,
} from '../data/androidBlueprint';
import type { Translations } from '../data/i18n';
import { copyToClipboard } from '../utils/format';

interface BlueprintViewProps {
  t: Translations;
  lang: 'en' | 'bn';
}

export function BlueprintView({ t, lang }: BlueprintViewProps) {
  const [selectedPath, setSelectedPath] = useState(BLUEPRINT_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [section, setSection] = useState<'files' | 'roadmap'>('files');

  const activeFile =
    BLUEPRINT_FILES.find((f) => f.path === selectedPath) ?? BLUEPRINT_FILES[0];

  const handleCopy = async () => {
    const ok = await copyToClipboard(activeFile.content);
    if (ok) {
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {t.blueprint.title}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 font-mono">
            com.prodialer · AGP 8.9.2 · Kotlin 2.0.21 · Compose BOM 2025.02.00 · SDK 26–35
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-xl">
          <button
            type="button"
            onClick={() => setSection('files')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              section === 'files'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#52647D] dark:text-[#94A3B8]'
            }`}
          >
            {t.blueprint.files}
          </button>
          <button
            type="button"
            onClick={() => setSection('roadmap')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              section === 'roadmap'
                ? 'bg-[#2563EB] text-white'
                : 'text-[#52647D] dark:text-[#94A3B8]'
            }`}
          >
            {t.blueprint.roadmap}
          </button>
        </div>
      </div>

      {/* Modular Package Overview */}
      <div className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#52647D] dark:text-[#94A3B8] mb-2">
          <FolderGit2 className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
          Clean Architecture Modules (com.prodialer)
        </div>
        <div className="text-xs font-mono text-[#0B1526] dark:text-[#CBD5E1] leading-relaxed">
          {PROJECT_MODULES.join(' · ')}
        </div>
      </div>

      {section === 'files' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* File Tree */}
          <aside className="lg:col-span-4 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-3 space-y-1">
            {BLUEPRINT_FILES.map((file) => {
              const shortName = file.path.split('/').pop() ?? file.path;
              const isSelected = activeFile.path === file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-[#EBF1F8] dark:bg-[#111D33] text-[#0B1526] dark:text-white'
                      : 'text-[#52647D] dark:text-[#94A3B8] hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]/50'
                  }`}
                >
                  <FileCode2 className="w-4 h-4 mt-0.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold truncate">{shortName}</div>
                    <div className="text-[11px] truncate opacity-80">{file.module}</div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Code Viewer */}
          <section className="lg:col-span-8 bg-[#060B14] border border-[#1E2E4A] rounded-2xl overflow-hidden text-[#E2E8F0]">
            <div className="px-4 py-3 border-b border-[#1E2E4A] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#0C1424]">
              <div className="min-w-0">
                <div className="text-xs font-mono font-semibold text-white truncate">
                  {activeFile.path}
                </div>
                <div className="text-[11px] text-[#94A3B8] mt-0.5 truncate">
                  {activeFile.summary}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shrink-0 self-start sm:self-auto whitespace-nowrap"
              >
                {copiedPath === activeFile.path ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {t.blueprint.copied}
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    {t.blueprint.copyCode}
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-[600px] overflow-y-auto">
              <code>{activeFile.content}</code>
            </pre>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ROADMAP_PHASES.map((item) => (
            <article
              key={item.phase}
              className="bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                  {item.phase}. {lang === 'bn' ? item.titleBn : item.title}
                </h2>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              </div>
              <ul className="space-y-1 text-xs text-[#52647D] dark:text-[#94A3B8]">
                {item.deliverables.map((d) => (
                  <li key={d}>· {d}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
