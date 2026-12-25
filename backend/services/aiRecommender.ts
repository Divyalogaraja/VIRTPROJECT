import { GoogleGenAI } from '@google/genai';
import type { PropertyRecord, UserPreferences } from './types.ts';

export interface RecommendationItem {
  propertyId: string;
  propertyName: string;
  city: string;
  style: string;
  startingRate: number;
  guestRating: number;
  image: string;
  matchScore: number;
  reasons: string[];
  accessibilityMatched: string[];
}

export interface RecommendationResult {
  engine: 'gemini' | 'rule_based';
  note: string;
  items: RecommendationItem[];
}

export function runRuleBasedMatcher(
  properties: PropertyRecord[],
  prefs: Partial<UserPreferences>,
  pastCities: string[],
  budgetMax?: number
): RecommendationResult {
  const needs = prefs.accessibilityNeeds || {
    wheelchairAccessible: false,
    rollInShower: false,
    visualAlerts: false,
    hearingLoop: false,
    lowBedHeight: false,
    elevatorProximity: false,
  };

  const scored: RecommendationItem[] = properties
    .filter((p) => p.active)
    .map((p) => {
      let score = 60;
      const reasons: string[] = [];
      const accessibilityMatched: string[] = [];

      if (prefs.preferredAmbience && prefs.preferredAmbience !== 'any' && p.style === prefs.preferredAmbience) {
        score += 18;
        reasons.push(`Matches your ${p.style} stay preference`);
      }

      if (budgetMax && p.startingRate <= budgetMax) {
        score += 10;
        reasons.push(`Within your nightly target of ₹${budgetMax.toLocaleString('en-IN')}`);
      } else if (budgetMax && p.startingRate > budgetMax) {
        score -= 8;
      }

      if (pastCities.includes(p.city)) {
        score += 6;
        reasons.push(`Familiar destination from your stay history (${p.city})`);
      } else {
        score += 4;
        reasons.push(`New destination to expand your InnReservaa journey`);
      }

      const featureLower = p.accessibilityFeatures.map((f) => f.toLowerCase());
      if (needs.wheelchairAccessible && featureLower.some((f) => f.includes('wheelchair'))) {
        score += 6;
        accessibilityMatched.push('Wheelchair-accessible routes');
      }
      if (needs.rollInShower && featureLower.some((f) => f.includes('roll-in'))) {
        score += 6;
        accessibilityMatched.push('Roll-in shower suites');
      }
      if (needs.hearingLoop && featureLower.some((f) => f.includes('hearing'))) {
        score += 5;
        accessibilityMatched.push('Hearing loop equipped');
      }
      if (needs.visualAlerts && featureLower.some((f) => f.includes('visual'))) {
        score += 5;
        accessibilityMatched.push('Visual fire/door alerts');
      }
      if (needs.elevatorProximity && featureLower.some((f) => f.includes('elevator') || f.includes('lift'))) {
        score += 4;
        accessibilityMatched.push('Priority elevator access');
      }

      if (prefs.quietRoom && p.amenities.some((a) => /spa|garden|quiet|lounge|sanctuary/i.test(a))) {
        score += 5;
        reasons.push('Quiet sanctuary wings and acoustic glazing');
      }

      if (p.guestRating >= 4.8) {
        score += 4;
        reasons.push(`Highly rated at ${p.guestRating.toFixed(1)} across ${p.reviewCount} verified stays`);
      }

      return {
        propertyId: p.id,
        propertyName: p.name,
        city: p.city,
        style: p.style,
        startingRate: p.startingRate,
        guestRating: p.guestRating,
        image: p.images[0] || '',
        matchScore: Math.min(99, Math.max(55, score)),
        reasons: reasons.slice(0, 3),
        accessibilityMatched,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);

  return {
    engine: 'rule_based',
    note: 'Transparent rule-based matching using your saved ambience, budget, stay history, and accessibility profile.',
    items: scored.slice(0, 4),
  };
}

export async function runGeminiRecommendations(
  properties: PropertyRecord[],
  prefs: Partial<UserPreferences>,
  pastCities: string[],
  budgetMax?: number,
  tripNote?: string
): Promise<RecommendationResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const compactProps = properties.map((p) => ({
    id: p.id,
    name: p.name,
    city: p.city,
    style: p.style,
    startingRate: p.startingRate,
    rating: p.guestRating,
    amenities: p.amenities,
    accessibilityFeatures: p.accessibilityFeatures,
  }));

  const prompt = [
    `Select the top 3 InnReservaa hotels for this traveler.`,
    `Preferences: ${JSON.stringify(prefs)}`,
    `Past visited cities: ${pastCities.join(', ') || 'None yet'}`,
    budgetMax ? `Budget ceiling per night (INR): ${budgetMax}` : 'No strict budget ceiling',
    tripNote ? `Traveler note: ${tripNote}` : '',
    `Available hotels: ${JSON.stringify(compactProps)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are the InnReservaa concierge recommender. Return concise, practical hotel match reasons grounded strictly in the provided hotel list and traveler preferences.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                propertyId: { type: 'string' },
                matchScore: { type: 'number' },
                reasons: { type: 'array', items: { type: 'string' } },
                accessibilityMatched: { type: 'array', items: { type: 'string' } },
              },
              required: ['propertyId', 'matchScore', 'reasons', 'accessibilityMatched'],
            },
          },
        },
        required: ['summary', 'recommendations'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Recommendation service returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as {
    summary: string;
    recommendations: Array<{
      propertyId: string;
      matchScore: number;
      reasons: string[];
      accessibilityMatched: string[];
    }>;
  };

  const propMap = new Map(properties.map((p) => [p.id, p]));
  const items: RecommendationItem[] = parsed.recommendations
    .filter((r) => propMap.has(r.propertyId))
    .map((r) => {
      const p = propMap.get(r.propertyId)!;
      return {
        propertyId: p.id,
        propertyName: p.name,
        city: p.city,
        style: p.style,
        startingRate: p.startingRate,
        guestRating: p.guestRating,
        image: p.images[0] || '',
        matchScore: Math.min(99, Math.max(50, Math.round(r.matchScore))),
        reasons: r.reasons.slice(0, 3),
        accessibilityMatched: r.accessibilityMatched.slice(0, 3),
      };
    });

  return {
    engine: 'gemini',
    note: parsed.summary || 'Personalized picks generated by InnReservaa AI Concierge.',
    items,
  };
}
