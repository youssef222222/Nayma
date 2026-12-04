import type { TaskCategory } from './supabase';

export interface TemplateTask {
  titleKey: string;
  category: TaskCategory;
  is_fixed: boolean;
  scheduled_time: string;
  end_time: string;
}

export const TEMPLATES: Record<string, { labelKey: string; emoji: string; tasks: TemplateTask[] }> = {
  student: {
    labelKey: 'type.student',
    emoji: '🎓',
    tasks: [
      { titleKey: 'tmpl.student.classMorning', category: 'study', is_fixed: true, scheduled_time: '08:00', end_time: '10:00' },
      { titleKey: 'tmpl.student.breakfast', category: 'break', is_fixed: false, scheduled_time: '10:00', end_time: '10:30' },
      { titleKey: 'tmpl.student.classAft', category: 'study', is_fixed: true, scheduled_time: '14:00', end_time: '16:00' },
      { titleKey: 'tmpl.student.lunch', category: 'break', is_fixed: false, scheduled_time: '12:30', end_time: '13:30' },
      { titleKey: 'tmpl.student.revision', category: 'study', is_fixed: false, scheduled_time: '16:30', end_time: '18:00' },
      { titleKey: 'tmpl.student.sport', category: 'sport', is_fixed: false, scheduled_time: '18:30', end_time: '19:30' },
    ],
  },
  freelancer: {
    labelKey: 'type.freelancer',
    emoji: '💻',
    tasks: [
      { titleKey: 'tmpl.freelancer.emails', category: 'work', is_fixed: true, scheduled_time: '09:00', end_time: '09:30' },
      { titleKey: 'tmpl.freelancer.clientA', category: 'work', is_fixed: true, scheduled_time: '09:30', end_time: '12:30' },
      { titleKey: 'tmpl.freelancer.lunch', category: 'break', is_fixed: false, scheduled_time: '12:30', end_time: '13:30' },
      { titleKey: 'tmpl.freelancer.clientB', category: 'work', is_fixed: true, scheduled_time: '13:30', end_time: '16:00' },
      { titleKey: 'tmpl.freelancer.outreach', category: 'work', is_fixed: false, scheduled_time: '16:30', end_time: '17:15' },
      { titleKey: 'tmpl.freelancer.sport', category: 'sport', is_fixed: false, scheduled_time: '18:00', end_time: '19:00' },
    ],
  },
  employee: {
    labelKey: 'type.employee',
    emoji: '💼',
    tasks: [
      { titleKey: 'tmpl.employee.commute', category: 'personal', is_fixed: true, scheduled_time: '08:00', end_time: '08:30' },
      { titleKey: 'tmpl.employee.workMorning', category: 'work', is_fixed: true, scheduled_time: '08:30', end_time: '12:30' },
      { titleKey: 'tmpl.employee.lunch', category: 'break', is_fixed: true, scheduled_time: '12:30', end_time: '13:30' },
      { titleKey: 'tmpl.employee.workAft', category: 'work', is_fixed: true, scheduled_time: '13:30', end_time: '17:30' },
      { titleKey: 'tmpl.employee.commuteHome', category: 'personal', is_fixed: true, scheduled_time: '17:30', end_time: '18:00' },
      { titleKey: 'tmpl.employee.sport', category: 'sport', is_fixed: false, scheduled_time: '18:30', end_time: '19:30' },
    ],
  },
  other: {
    labelKey: 'type.other',
    emoji: '✨',
    tasks: [
      { titleKey: 'tmpl.other.wake', category: 'personal', is_fixed: true, scheduled_time: '07:30', end_time: '08:15' },
      { titleKey: 'tmpl.other.lunch', category: 'break', is_fixed: true, scheduled_time: '12:30', end_time: '13:30' },
      { titleKey: 'tmpl.other.sport', category: 'sport', is_fixed: false, scheduled_time: '18:00', end_time: '19:00' },
      { titleKey: 'tmpl.other.personal', category: 'personal', is_fixed: false, scheduled_time: '19:00', end_time: '21:00' },
    ],
  },
};
