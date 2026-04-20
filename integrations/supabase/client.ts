import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Database } from './types';
import { createClient } from '@supabase/supabase-js';

// These values are hardcoded (not env vars) so they are always present in a
// standalone APK build — no risk of "undefined" at runtime.
const SUPABASE_URL = "https://vidgdwhshnqwgwuqhhmh.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpZGdkd2hzaG5xd2d3dXFoaG1oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwMjc1MjksImV4cCI6MjA4NTYwMzUyOX0.EaOq_IPzBVf4exX7DRf5X83S-mbk60AGGy-9i2WELZI";

console.log("[Supabase] Initializing client with URL:", SUPABASE_URL);

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
