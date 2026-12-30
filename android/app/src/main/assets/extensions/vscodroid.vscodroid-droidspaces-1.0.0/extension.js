'use strict';

// No workspace configuration or project scripts enter the privileged command.
const valid = value => typeof value === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(value);

function terminalOptions(container, user, pt) {
    if (!valid(container) || !valid(user)) throw new Error('Invalid Droidspaces login');
    const enter = [
        'for ds in /data/local/Droidspaces/bin/droidspaces /vendor/bin/droidspaces /system/bin/droidspaces; do',
        '  if [ -x "$ds" ]; then',
        '    exec "$ds" --name=' + container + ' enter ' + user,
        '  fi',
        'done',
        'echo "Droidspaces: binary not found" >&2',
        'exit 127',
    ].join('\n');
    return {
        name: 'Droidspaces · ' + user + '@' + container,
        cwd: '/',
        shellPath: '/system/bin/sh',
        shellArgs: ['-c', 'unset LD_PRELOAD LD_LIBRARY_PATH ENV BASH_ENV; export PATH=/system/bin:/system/xbin:/vendor/bin:/sbin; exec su -c "$1"', 'droidspaces', enter],
        strictEnv: true,
        env: { TERM: 'xterm-256color', PATH: '/system/bin:/system/xbin:/vendor/bin:/sbin' },
        waitOnExit: pt ? 'Sessão encerrada. Confira o root e se o container está ligado. Pressione uma tecla para fechar.'
                       : 'Session ended. Check root access and container status. Press any key to close.',
    };
}

function activate(context) {
    const vscode = require('vscode');
    const pt = /^pt\b/i.test(vscode.env.language);
    const tr = (en, br) => pt ? br : en;
    async function choose() {
        if (!vscode.workspace.isTrusted) return;
        const ask = (prompt, value) => vscode.window.showInputBox({
            title: 'Droidspaces', prompt, value,
            validateInput: input => valid(input) ? undefined :
                tr('Use 1–64 letters, digits, dots, underscores or hyphens. Start with a letter, digit or underscore.',
                   'Use de 1 a 64 letras, números, pontos, _ ou hífens. Comece com letra, número ou _.'),
        });
        const name = await ask(tr('Running container', 'Container em execução'), context.globalState.get('container', 'server'));
        if (!name) return;
        const user = await ask(tr('Linux user', 'Usuário Linux'), context.globalState.get('user:' + name, ''));
        if (!user) return;
        const action = tr('Open terminal', 'Abrir terminal');
        const choice = await vscode.window.showWarningMessage(
            tr('Use Android root to enter ', 'Usar root do Android para entrar em ') + user + '@' + name + '?',
            { modal: true, detail: tr('Only the terminal enters the container. Root permission applies to the entire VSCodroid app, including extensions.',
                'Só o terminal entra no container. A permissão root vale para todo o VSCodroid, inclusive extensões.') }, action);
        if (choice !== action || !vscode.workspace.isTrusted) return;
        const options = terminalOptions(name, user, pt);
        await context.globalState.update('container', name);
        await context.globalState.update('user:' + name, user);
        return options;
    }
    context.subscriptions.push(
        vscode.commands.registerCommand('vscodroid.droidspaces.open', async () => {
            const options = await choose();
            if (options) vscode.window.createTerminal(options).show();
        }),
        vscode.window.registerTerminalProfileProvider('vscodroid.droidspaces', {
            async provideTerminalProfile(token) {
                const options = await choose();
                if (options && !token.isCancellationRequested) return new vscode.TerminalProfile(options);
            },
        }),
    );
}

module.exports = { activate, terminalOptions };
