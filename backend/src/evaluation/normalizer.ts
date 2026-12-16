export interface NormalizationOptions {
  caseSensitive?: boolean;
  normalizeWhitespace?: boolean;
  ignorePunctuation?: boolean;
}

export function normalizeAnswerText(input: string, options: NormalizationOptions = {}): string {
  const {
    caseSensitive = false,
    normalizeWhitespace = true,
    ignorePunctuation = true,
  } = options;

  let text = input ?? '';

  if (!caseSensitive) {
    text = text.toLowerCase();
  }

  if (ignorePunctuation) {
    // Replace punctuation with spaces so word boundaries aren't merged, then whitespace normalization collapses them
    text = text.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  }

  if (normalizeWhitespace) {
    text = text.replace(/\s+/g, ' ').trim();
  } else {
    text = text.trim();
  }

  return text;
}

/**
 * Tokenizes text into normalized lowercase word tokens for token/phrase matching.
 */
export function tokenizeText(input: string): string[] {
  const normalized = normalizeAnswerText(input, {
    caseSensitive: false,
    normalizeWhitespace: true,
    ignorePunctuation: true,
  });
  if (!normalized) {
    return [];
  }
  return normalized.split(' ');
}

/**
 * Checks whether a target phrase appears as whole token boundaries inside text.
 * Prevents substring false-positives (e.g., "or" inside "sort").
 */
export function containsWholeTerm(normalizedTokens: string[], term: string): boolean {
  const termTokens = tokenizeText(term);
  if (termTokens.length === 0 || normalizedTokens.length < termTokens.length) {
    return false;
  }

  for (let i = 0; i <= normalizedTokens.length - termTokens.length; i++) {
    let matched = true;
    for (let j = 0; j < termTokens.length; j++) {
      if (normalizedTokens[i + j] !== termTokens[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return true;
    }
  }
  return false;
}
