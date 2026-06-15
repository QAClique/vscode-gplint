import type { Envelope, SourceMediaType } from '@cucumber/messages';

export interface GherkinModule {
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
  SourceMediaType: typeof SourceMediaType;
  IdGenerator: { incrementing: () => () => string };
}

export interface GherkinDeps {
  gherkin: GherkinModule;
  messages: MessagesModule;
}

export function parseGherkinContent(
  content: string,
  uri: string,
  deps: GherkinDeps,
): { gherkinData: any; parseErrors: any[] } {
  const { gherkin, messages } = deps;

  const envelopes = gherkin.generateMessages(
    content,
    uri,
    messages.SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
    {
      includeGherkinDocument: true,
      includePickles: true,
      includeSource: true,
      newId: messages.IdGenerator.incrementing(),
    },
  );

  let feature: any;
  const pickles: any[] = [];
  const parseErrors: any[] = [];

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

  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const file = {
    relativePath: uri,
    lines: content.split(eol),
    EOL: eol,
  };

  return { gherkinData: { feature, pickles, file }, parseErrors };
}
