import { missingInfoFieldKey } from '@/lib/resume/missingInfo';
import type { SkillEntry } from '@/lib/resume/schema';

import type { ResumeEditorActions } from '../../hooks/useResumeEditor';
import EditableText from './EditableText';
import { ResumeEntry, ResumeSection } from './ResumeSection';

type SkillsSectionProps = {
  entries: SkillEntry[];
  actions: ResumeEditorActions;
};

/** Technical Skills: one `\textbf{category}{: items}` line per entry. */
export default function SkillsSection({ entries, actions }: SkillsSectionProps) {
  return (
    <ResumeSection
      id="skills"
      entryCount={entries.length}
      addLabel="Add skill category"
      onAdd={() => actions.addEntry('skills')}
      dense
    >
      {entries.map((entry, index) => {
        const edit = (field: keyof SkillEntry) => (value: string) =>
          actions.updateField({ section: 'skills', index, field }, value);

        return (
          <ResumeEntry key={index} removeLabel="Remove skill category" onRemove={() => actions.removeEntry('skills', index)}>
            <p className="text-[10pt]">
              <EditableText value={entry.category} placeholder="Category" fieldKey={missingInfoFieldKey({ section: 'skills', index, field: 'category' })} className="font-bold" onChange={edit('category')} />
              {': '}
              <EditableText value={entry.items} placeholder="Skills, comma separated" fieldKey={missingInfoFieldKey({ section: 'skills', index, field: 'items' })} onChange={edit('items')} />
            </p>
          </ResumeEntry>
        );
      })}
    </ResumeSection>
  );
}
