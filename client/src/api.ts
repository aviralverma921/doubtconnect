export interface User {
  id: string;
  email: string | null;
  username?: string | null;
  full_name: string;
  role: 'student' | 'helper' | 'admin';
  provider: string;
  telegram_id?: string | null;
  email_verified: number;
  avatar_url: string;
  created_at: number;
}

export interface UserProfile {
  user_id: string;
  college_name: string;
  university_name: string;
  school_name?: string;
  city: string;
  course: string;
  department: string;
  degree: string;
  academic_year: string;
  semester: string;
  bio: string;
  skills_json: string;
  langs_json: string;
  availability: 'Available' | 'Busy' | 'Offline';
  is_verified_helper: number;
  privacy_json: string;
  online_status: number;
  featured_badges_json: string;
  active_frame: string;
  active_theme: string;
}

export interface Gamification {
  user_id: string;
  xp: number;
  reputation: number;
  level: number;
  title: string;
  streak_days: number;
  doubts_solved: number;
  students_helped: number;
  games_completed: number;
  quizzes_won: number;
  unlocked_cosmetics_json: string;
}

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { 'Content-Type': 'application/json', ...(options.headers as Record<string, string>) };

  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    if (data.code) err.code = data.code;
    if (typeof data.retryAfter === 'number') err.retryAfter = data.retryAfter;
    if (res.status === 401 && data.code === 'RELEASE_UPDATED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dc:release-logout', { detail: { message: data.error } }));
    }
    throw err;
  }
  return data as T;
}
