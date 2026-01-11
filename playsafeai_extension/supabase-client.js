// Supabase Client for SafePlayAI Extension
// Uses Supabase REST API (no external dependencies needed)

const SUPABASE_URL = 'https://rfckejeoneliaxzsoffp.supabase.co';
const SUPABASE_ANON_KEY = 'sbp_a45795dd937890650d0c0abee990934797913625';

class SupabaseClient {
  constructor() {
    this.url = SUPABASE_URL;
    this.key = SUPABASE_ANON_KEY;
    this.table = 'toxic_messages';
  }

  async insertToxicMessage(data) {
    try {
      const response = await fetch(`${this.url}/rest/v1/${this.table}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': this.key,
          'Authorization': `Bearer ${this.key}`,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          game_name: data.gameName || 'Unknown',
          username: data.username || null,
          message_text: data.messageText || '',
          full_message: data.fullMessage || '',
          detected_word: data.detectedWord || null,
          detected_category: data.detectedCategory || null,
          url: data.url || null,
          timestamp: new Date().toISOString()
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Supabase insert failed: ${response.status} - ${errorText}`);
      }

      console.log('[SafePlayAI] ✅ Toxic message stored in Supabase');
      return true;
    } catch (error) {
      console.error('[SafePlayAI] ❌ Error storing in Supabase:', error);
      return false;
    }
  }

  async getToxicCountsByGame() {
    try {
      // Use the game_toxic_stats view or aggregate query
      const response = await fetch(
        `${this.url}/rest/v1/rpc/get_game_toxic_counts`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': this.key,
            'Authorization': `Bearer ${this.key}`
          },
          body: JSON.stringify({})
        }
      );

      if (!response.ok) {
        // Fallback to direct query if RPC doesn't exist
        return await this.getToxicCountsByGameFallback();
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('[SafePlayAI] ❌ Error fetching counts from Supabase:', error);
      return await this.getToxicCountsByGameFallback();
    }
  }

  async getToxicCountsByGameFallback() {
    try {
      // Direct query with aggregation
      const response = await fetch(
        `${this.url}/rest/v1/${this.table}?select=game_name&order=created_at.desc`,
        {
          method: 'GET',
          headers: {
            'apikey': this.key,
            'Authorization': `Bearer ${this.key}`,
            'Range': '0-9999' // Get all records (adjust limit as needed)
          }
        }
      );

      if (!response.ok) {
        throw new Error(`Supabase query failed: ${response.status}`);
      }

      const data = await response.json();
      
      // Aggregate by game name
      const counts = {};
      data.forEach(record => {
        const gameName = record.game_name || 'Unknown';
        counts[gameName] = (counts[gameName] || 0) + 1;
      });

      return Object.entries(counts).map(([gameName, count]) => ({
        game_name: gameName,
        total_toxic_messages: count
      }));
    } catch (error) {
      console.error('[SafePlayAI] ❌ Error in fallback query:', error);
      return [];
    }
  }

  async getTodayToxicCount() {
    try {
      const today = new Date().toISOString().split('T')[0];
      const response = await fetch(
        `${this.url}/rest/v1/${this.table}?created_at=gte.${today}T00:00:00Z&select=id`,
        {
          method: 'GET',
          headers: {
            'apikey': this.key,
            'Authorization': `Bearer ${this.key}`,
            'Prefer': 'count=exact'
          }
        }
      );

      if (!response.ok) {
        throw new Error(`Supabase query failed: ${response.status}`);
      }

      // Get count from Content-Range header
      const contentRange = response.headers.get('content-range');
      if (contentRange) {
        const match = contentRange.match(/\/(\d+)/);
        return match ? parseInt(match[1]) : 0;
      }

      const data = await response.json();
      return Array.isArray(data) ? data.length : 0;
    } catch (error) {
      console.error('[SafePlayAI] ❌ Error fetching today count:', error);
      return 0;
    }
  }
}

// Export for use in content script
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SupabaseClient;
}

