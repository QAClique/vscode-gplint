// Not fully verified yet
import { join } from "node:path";

import { commands, window, workspace } from "vscode";
import { LanguageClient, TransportKind } from "vscode-languageclient/node";

import type { ExtensionContext, LogOutputChannel } from "vscode";
import type {
  LanguageClientOptions,
  ServerOptions,
} from "vscode-languageclient/node";

let client: LanguageClient | undefined;
let outputChannel: LogOutputChannel;

/**
 * Activates the GPLint extension and starts the language client
 *
 * @param context VS Code extension context
 * @returns promise that resolves once startup has been attempted
 */
export async function activate(context: ExtensionContext): Promise<void> {
  outputChannel = window.createOutputChannel("GPLint", { log: true });
  outputChannel.appendLine("GPLint extension activating...");
  outputChannel.appendLine(`Extension path: ${context.extensionPath}`);

  if (!workspace.isTrusted) {
    outputChannel.appendLine(
      "Workspace is not trusted. GPLint is disabled until the workspace is trusted.",
    );
    return;
  }

  const serverModule = context.asAbsolutePath(
    join("server", "out", "server.js"),
  );
  outputChannel.appendLine(`Server module: ${serverModule}`);

  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: {
      module: serverModule,
      transport: TransportKind.ipc,
      options: { execArgv: ["--nolazy", "--inspect=6009"] },
    },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [
      { scheme: "file", language: "gherkin" },
      { scheme: "file", language: "feature" },
      { scheme: "file", language: "cucumber" },
      { scheme: "file", pattern: "**/*.feature" },
      { scheme: "file", pattern: "**/*.gherkin" },
      { scheme: "file", pattern: "**/*.cucumber" },
    ],
    synchronize: {
      fileEvents: workspace.createFileSystemWatcher("**/.gplintrc"),
    },
    diagnosticPullOptions: {
      onChange: true,
      onSave: true,
    },
    outputChannel,
  };

  client = new LanguageClient(
    "gplint",
    "GPLint Language Server",
    serverOptions,
    clientOptions,
  );

  context.subscriptions.push(
    commands.registerCommand("gplint.restart", async () => {
      if (client) {
        outputChannel.appendLine("Restarting GPLint server...");
        await client.restart();
        window.showInformationMessage("GPLint server restarted.");
      }
    }),
    commands.registerCommand("gplint.revalidate", async () => {
      if (client) {
        outputChannel.appendLine("Revalidating all files...");
        await client.sendRequest("gplint/revalidate");
      }
    }),
  );

  try {
    await client.start();
    outputChannel.appendLine("GPLint Language Server started successfully,");
  } catch (err) {
    outputChannel.appendLine(
      `ERROR: Failed to start GPLint server: ${err instanceof Error ? err.message : String(err)}`,
    );
    window.showErrorMessage(
      "GPLint: Failed to start language server. See Output > GPLint.",
    );
  }
}

/**
 * Stops the GPLint language client when the extension deactivates
 *
 * @returns promise that resolves once the client has stopped
 */
export async function deactivate(): Promise<void> {
  if (client) {
    await client.stop();
  }
}
