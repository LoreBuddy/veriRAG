import { describe, expect, it } from 'vitest';
import { normalizePublicErrorInfo, publicErrorMessage } from './publicError';

describe('web research public errors', () => {
  const messages = [
    ['WEB_SEARCH_UNAVAILABLE', 'The web search request failed, so no results were retrieved.'],
    ['WEB_FETCH_UNAVAILABLE', 'Web page extraction failed, so source content could not be retrieved.'],
    ['WEB_INVALID_SEARCH_RESPONSE', 'The web search service returned an invalid response.'],
    ['WEB_INVALID_EXTRACT_RESPONSE', 'The web content extractor returned an invalid response.'],
    ['WEB_INVALID_CONTENT', 'Web content is invalid and cannot support an answer.'],
    ['WEB_DEADLINE_EXCEEDED', 'This web research run reached its time limit.'],
    ['WEB_RESEARCH_DISABLED', 'Web research is not enabled.'],
    ['WEB_RESEARCH_CLOSED', 'The web research service is unavailable.'],
    ['WEB_RESEARCH_NOT_STARTED', 'The web research service has not started.'],
    ['WEB_RESEARCH_RUNTIME_NOT_CONFIGURED', 'The web research service is not configured.'],
    ['WEB_INVALID_INPUT', 'Invalid web research parameters; revise the query.'],
    ['WEB_INPUT_TOO_LARGE', 'The web research input is too long; narrow the search scope.'],
    ['WEB_OUTPUT_TOO_LARGE', 'The web research results exceed the size limit.'],
    ['WEB_INVALID_EVIDENCE', 'Web evidence is invalid and cannot support an answer.'],
    ['WEB_INVALID_SOURCE_ID', 'Invalid web source identifier.'],
    ['WEB_SOURCE_NOT_FOUND', 'This web source is not available for the current run.'],
    ['WEB_SOURCE_UNKNOWN', 'The answer cited an unknown source from this run.'],
    ['WEB_SOURCE_CONTEXT_CLOSED', 'The web source context for this run is closed.'],
    ['WEB_SOURCE_LIMIT', 'This run reached its web source limit.'],
    ['WEB_SOURCE_INVALID_CONTENT', 'NetworkSourcesThe content is invalid and cannot be used as a basis for an answer'],
    ['WEB_FETCH_BUDGET_EXHAUSTED', 'This run exhausted its web extraction budget; answer using the available results.'],
  ];

  it.each(messages)(
    'maps %s without exposing server details or changing retryability',
    (code, message) => {
      expect(publicErrorMessage(code)).toBe(message);
      for (const retryable of [false, true]) {
        expect(
          normalizePublicErrorInfo({
            error_code: code,
            message: 'upstream secret response',
            retryable,
          })
        ).toMatchObject({ code, message, retryable });
      }
    }
  );

  it('replays a non-retryable search failure without calling it a temporary outage', () => {
    expect(
      normalizePublicErrorInfo({
        error_code: 'WEB_SEARCH_UNAVAILABLE',
        retryable: false,
        message: 'The service is temporarily unavailable.',
      })
    ).toMatchObject({
      code: 'WEB_SEARCH_UNAVAILABLE',
      message: 'The web search request failed, so no results were retrieved.',
      retryable: false,
    });
  });
});

describe('web context budget public error', () => {
  it('keeps the dedicated code and shows a specific message', () => {
    const code = 'WEB_TOOL_RESULT_CONTEXT_BUDGET_EXCEEDED';

    expect(publicErrorMessage(code)).toBe('The search results exceeded the context budget. Narrow the search and try again.');
    expect(
      normalizePublicErrorInfo({
        error: {
          code,
          message: 'server fallback',
          retryable: false,
          category: 'web_research',
        },
      })
    ).toMatchObject({
      code,
      message: 'The search results exceeded the context budget. Narrow the search and try again.',
      retryable: false,
    });
  });

  it('keeps tool guardrail denials specific instead of falling back to an internal error', () => {
    expect(publicErrorMessage('TOOL_GUARDRAIL_DENIED')).toBe('This tool call was denied by the safety policy.');
    expect(
      normalizePublicErrorInfo({
        error_code: 'TOOL_GUARDRAIL_DENIED',
        message: 'The service is temporarily unavailable.',
      })
    ).toMatchObject({
      code: 'TOOL_GUARDRAIL_DENIED',
      message: 'This tool call was denied by the safety policy.',
      retryable: false,
    });
  });

  it('keeps model call budget failures specific', () => {
    expect(publicErrorMessage('MODEL_CALL_LIMIT_EXCEEDED')).toBe(
      'This run reached the model call limit. Narrow the question and try again.'
    );
  });

  it('describes automatic context trimming without reporting a service outage', () => {
    expect(
      normalizePublicErrorInfo({
        code: 'CONTEXT_TRIMMED',
        message: 'The service is temporarily unavailable.',
        retryable: false,
      })
    ).toMatchObject({
      code: 'CONTEXT_TRIMMED',
      message: 'Earlier context was summarized automatically so the run could continue.',
      retryable: false,
    });
  });
});
