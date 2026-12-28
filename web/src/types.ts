export type Load = 'hard' | 'medium' | 'easy' | 'add-on';
export interface Workout {
  id: number; title: string; minutes: number; level: number | null; load_type: Load;
  main_goal: string; also_helps: string; body_focus: string; why_it_helps_me: string;
  equipment: string; basis: 'described' | 'title' | 'my log';
  favourite: number; dislike: number; avoid: number; tags_confirmed: number; my_rating: number | null;
}
export interface Slot {
  id: number; plan_id: number; date: string; position: number; kind: 'ddpy' | 'weights';
  catalogue_id: number | null; routine: string | null; reason: string;
  alt_catalogue_id: number | null; swapped_to: number | null; status: string; note: string | null;
}
export interface Session {
  id: number; date: string; catalogue_id: number | null; title: string; slot_id: number | null;
  duration_s: number | null; calories: number | null; avg_hr: number | null;
  effort: number | null; pain: number | null; pain_area: string | null; note: string | null; source: string;
}
export interface LiftSet {
  id: number; date: string; routine: string; exercise: string; set_no: number;
  weight_kg: number; reps: number; lowering_s: number | null; pause_s: number | null; reps_left: number | null;
}
