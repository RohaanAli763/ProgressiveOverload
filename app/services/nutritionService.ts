// Supabase access for calorie tracking (tables from migration 002_food.sql). Screens don't call
// the writes directly: they go through offlineSync, like workout writes.
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { FoodEntry, NutritionProfile } from '../lib/nutrition';

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Food eaten since a local date (YYYY-MM-DD). Returns null when the request failed. */
export async function fetchFoodEntriesOrNull(since: string): Promise<FoodEntry[] | null> {
  if (!isSupabaseConfigured) return [];

  try {
    const { data, error } = await supabase
      .from('food_entries')
      .select('id, eaten_on, meal, name, calories, protein, created_at')
      .gte('eaten_on', since)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Supabase] Error fetching food:', error.message);
      return null;
    }
    return (data ?? []).map((r: any) => ({
      id: r.id,
      eatenOn: r.eaten_on,
      meal: r.meal,
      name: r.name,
      calories: r.calories,
      protein: r.protein === null ? null : Number(r.protein),
      createdAt: r.created_at,
    }));
  } catch (err) {
    console.error('[Supabase] Unexpected error fetching food:', err);
    return null;
  }
}

export async function upsertFoodEntry(entry: FoodEntry): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    const userId = await currentUserId();
    if (!userId) return false;
    const { error } = await supabase.from('food_entries').upsert(
      {
        id: entry.id,
        user_id: userId,
        eaten_on: entry.eatenOn,
        meal: entry.meal,
        name: entry.name,
        calories: entry.calories,
        protein: entry.protein,
        created_at: entry.createdAt,
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.error('[Supabase] Error saving food:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error saving food:', err);
    return false;
  }
}

export async function deleteFoodEntry(foodId: string): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    const { error } = await supabase.from('food_entries').delete().eq('id', foodId);
    if (error) {
      console.error('[Supabase] Error deleting food:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error deleting food:', err);
    return false;
  }
}

/** `{ profile: null }` means no goal set up yet; a bare null means the request failed. */
export async function fetchNutritionProfileOrNull(): Promise<{ profile: NutritionProfile | null } | null> {
  if (!isSupabaseConfigured) return { profile: null };

  try {
    const { data, error } = await supabase
      .from('nutrition_goals')
      .select('sex, birth_year, height_cm, weight_kg, activity, goal, calorie_goal, protein_goal')
      .maybeSingle();

    if (error) {
      console.error('[Supabase] Error fetching nutrition goal:', error.message);
      return null;
    }
    if (!data) return { profile: null };
    return {
      profile: {
        sex: data.sex,
        birthYear: data.birth_year,
        heightCm: Number(data.height_cm),
        weightKg: Number(data.weight_kg),
        activity: data.activity,
        goal: data.goal,
        calorieGoal: data.calorie_goal,
        proteinGoal: data.protein_goal,
      },
    };
  } catch (err) {
    console.error('[Supabase] Unexpected error fetching nutrition goal:', err);
    return null;
  }
}

export async function upsertNutritionProfile(profile: NutritionProfile): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    const userId = await currentUserId();
    if (!userId) return false;
    const { error } = await supabase.from('nutrition_goals').upsert(
      {
        user_id: userId,
        sex: profile.sex,
        birth_year: profile.birthYear,
        height_cm: profile.heightCm,
        weight_kg: profile.weightKg,
        activity: profile.activity,
        goal: profile.goal,
        calorie_goal: profile.calorieGoal,
        protein_goal: profile.proteinGoal,
      },
      { onConflict: 'user_id' }
    );
    if (error) {
      console.error('[Supabase] Error saving nutrition goal:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error saving nutrition goal:', err);
    return false;
  }
}
