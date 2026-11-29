import type { LoginClient } from '#/server/login/LoginClient.js';
import { registeredBot, pilotEnabled, uuid, populationInventory } from './Accounts.js';

type Port = { postMessage(message: any): void };
export async function notifyHeadlessReady(client: LoginClient, port: Port) {
    if (pilotEnabled()) port.postMessage({ type: 'headless_ready', success: await client.headlessReady() });
}
export async function handleHeadlessRequest(client: LoginClient, port: Port, message: any): Promise<boolean> {
    if (message.type === 'headless_inventory') {
        try { port.postMessage({ type: 'headless_inventory', success: true, ...populationInventory(), service: await client.headlessStats() }); }
        catch { port.postMessage({ type: 'headless_inventory', success: false }); }
        return true;
    }
    if (message.type === 'headless_abort') {
        const success = uuid(message.token) && await client.headlessAbort(message.id, message.token);
        port.postMessage({ type: 'headless_abort', token: message.token, success }); return true;
    }
    if (message.type !== 'headless_login') return false;
    let username = '';
    try {
        if (!uuid(message.token)) throw new Error('invalid_session');
        const identity = registeredBot(message.id, true); username = identity.username;
        const response = await client.playerLogin(username, identity.password!, 0, message.token, '127.0.0.1', false, false, identity.id);
        port.postMessage({ ...response, type: 'headless_login', token: message.token, id: identity.id, username });
    } catch (error) {
        // Deliberately omit credential/key/DB error objects from runtime logs.
        const reason = error instanceof Error && /^[a-z_]{1,60}$/.test(error.message) ? error.message : 'identity_validation_failed';
        port.postMessage({ type: 'headless_login', token: message.token, id: message.id, username, reply: 7, reason });
    }
    return true;
}
