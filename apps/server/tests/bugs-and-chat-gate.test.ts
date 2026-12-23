import { describe, it, expect } from 'vitest';
import {
  isExplicitYes,
  extractLatestPreviewState,
  extractBudgetFromMessages,
  formatFriendlyToolError,
} from '../../web/src/lib/mcp-tools';

describe('Web Chat Gate, Budget Extraction & Friendly Errors (Bugs 1-3)', () => {
  it('detects explicit yes / haan and rejects ambiguous replies', () => {
    expect(isExplicitYes('yes')).toBe(true);
    expect(isExplicitYes('Yes!')).toBe(true);
    expect(isExplicitYes('haan')).toBe(true);
    expect(isExplicitYes('haan kar do')).toBe(true);
    expect(isExplicitYes('maybe')).toBe(false);
    expect(isExplicitYes('yes?')).toBe(false);
    expect(isExplicitYes('what is the total?')).toBe(false);
  });

  it('extracts preview confirmation state from AI SDK v7 tool parts and clears on place_order', () => {
    const messagesWithPreview = [
      { role: 'user', parts: [{ type: 'text', text: 'Spicy under ₹300' }] },
      {
        role: 'assistant',
        parts: [
          {
            type: 'tool-preview_order',
            state: 'output-available',
            output: {
              structuredContent: {
                confirmation_id: 'conf_123',
                requires_high_value_confirmation: false,
                totalAmount: 286,
              },
            },
          },
        ],
      },
    ];

    const state = extractLatestPreviewState(messagesWithPreview);
    expect(state.hasPreview).toBe(true);
    expect(state.confirmationId).toBe('conf_123');

    // After place_order succeeds, preview is cleared
    const afterPlace = [
      ...messagesWithPreview,
      { role: 'user', parts: [{ type: 'text', text: 'yes' }] },
      {
        role: 'assistant',
        parts: [
          {
            type: 'tool-place_order',
            state: 'output-available',
            output: { structuredContent: { order: { id: 'ord_1', status: 'PLACED' } } },
          },
        ],
      },
    ];
    expect(extractLatestPreviewState(afterPlace).hasPreview).toBe(false);
  });

  it('extracts chat budget from English and Hinglish user messages', () => {
    expect(
      extractBudgetFromMessages([{ role: 'user', content: 'Spicy under ₹300' }]),
    ).toBe(300);
    expect(
      extractBudgetFromMessages([{ role: 'user', content: '500 ke andar veg lunch' }]),
    ).toBe(500);
    expect(
      extractBudgetFromMessages([
        { role: 'user', parts: [{ type: 'text', text: 'max 250 please' }] },
      ]),
    ).toBe(250);
  });

  it('formats friendly tool error messages with refresh hint on expired/invalid confirmation', () => {
    const expired = formatFriendlyToolError(
      JSON.stringify({ code: 'confirmation_expired', error: 'expired' }),
    );
    expect(expired.message).toContain('expired');
    expect(expired.canRefreshPreview).toBe(true);

    const budget = formatFriendlyToolError(
      JSON.stringify({ code: 'budget_exceeded', total: 544, limit: 300 }),
    );
    expect(budget.message).toContain('₹544');
    expect(budget.message).toContain('₹300');

    const diffRest = formatFriendlyToolError(
      JSON.stringify({
        code: 'different_restaurant_cart',
        current_restaurant: { id: 'R073', name: 'Tadka Cafe 73' },
        new_restaurant: { id: 'R085', name: 'Sweet Corner 85' },
        requested_dish: { id: 'D0851', name: 'Rasmalai', quantity: 1 },
      }),
    );
    expect(diffRest.message).toBe(
      'Your cart has items from Tadka Cafe 73. Start a new cart with Sweet Corner 85?',
    );
    expect(diffRest.clearAndAdd?.dishId).toBe('D0851');
  });
});
