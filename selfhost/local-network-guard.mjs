// Loaded only by the local preview worker, never by the production service.
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';

const blocked = () => { throw new Error('В локальном предпросмотре исходящие соединения отключены.'); };
net.Socket.prototype.connect = blocked;
http.request = http.get = https.request = https.get = blocked;
globalThis.fetch = async () => blocked();
syncBuiltinESMExports();
