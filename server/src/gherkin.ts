import type { Envelope, SourceMediaType } from "@cucumber/messages";

export interface GherkinModule {
  /**
   * Generates Gherkin message envelopes for a feature document
   *
   * @param data raw feature content
   * @param uri document path or URI
   * @param mediaType Gherkin source media type
   * @param options parser output options and ID generator
   * @returns generated message envelopes
   */
  generateMessages: (
    data: string,
    uri: string,
    mediaType: SourceMediaType,
    options: {
      includeGherkinDocument?: boolean;
      includePickles?: boolean;
      includeSource?: boolean;
      newId?: () => string;
    },
  ) => readonly Envelope[];
}

export interface MessagesModule {
  /** Gherkin source media type constants */
  SourceMediaType: typeof SourceMediaType;
  /** Message ID generator factory */
  IdGenerator: {
    /**
     * Creates an ID generator that yields incrementing string IDs
     *
     * @returns function that returns a new unique ID string on each call
     */
    incrementing: () => () => string;
  };
}

export interface GherkinDeps {
  gherkin: GherkinModule;
  messages: MessagesModule;
}

/**
 * Parses Gherkin feature content into gplint's gherkinData shape and parse errors
 *
 * @param content raw feature file text
 * @param uri document path or URI passed to the Gherkin parser
 * @param deps resolved @cucumber/gherkin and @cucumber/messages modules
 * @returns gplint-compatible gherkinData and any Gherkin parse errors
 */
export function parseGherkinContent(
  content: string,
  uri: string,
  deps: GherkinDeps,
): {
  gherkinData: Record<string, unknown>;
  parseErrors: Record<string, unknown>[];
} {
  const { gherkin, messages } = deps;

  // @cucumber/gherkin requires the URI to end with .feature or .md
  // (see makeSourceEnvelope in @cucumber/gherkin). For .gherkin/.cucumber
  // documents we pass a .feature URI to the parser so it accepts the content,
  // while keeping the real document path for file.relativePath and diagnostics.
  const parserUri =
    uri.endsWith(".feature") || uri.endsWith(".md")
      ? uri
      : uri.replace(/\.(gherkin|cucumber)$/i, ".feature");

  const envelopes = gherkin.generateMessages(
    content,
    parserUri,
    messages.SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
    {
      includeGherkinDocument: true,
      includePickles: true,
      includeSource: true,
      newId: messages.IdGenerator.incrementing(),
    },
  );

  let feature: Record<string, unknown> | undefined;
  const pickles: Record<string, unknown>[] = [];
  const parseErrors: Record<string, unknown>[] = [];

  envelopes.forEach((envelope: Envelope) => {
    if (envelope.parseError) {
      parseErrors.push(envelope.parseError);
    }
    if (envelope.gherkinDocument?.feature) {
      feature = envelope.gherkinDocument.feature;
    }
    if (envelope.pickle) {
      pickles.push(envelope.pickle);
    }
  });

  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const file = {
    relativePath: parserUri,
    lines: content.split(eol),
    EOL: eol,
  };

  return { gherkinData: { feature, pickles, file }, parseErrors };
}
