import dgram from "node:dgram";
import zlib from "node:zlib";
import { config } from "./configService.ts";

const SALT = Buffer.from("b471e49539930dc9b5a131e6247c7387A");
const socket = dgram.createSocket("udp4");
socket.on("error", () => {});
socket.unref();

export const notifyNrs = (action: "addPendingFriend" | "addFriend" | "removeFriend", from: string, to: string): void => {
    const body = Buffer.concat([Buffer.from([0]), Buffer.from(`${action},${from},${to}`)]);
    const packet = Buffer.alloc(5 + body.length);
    body.copy(packet, 5);
    packet.writeUInt32BE(zlib.crc32(SALT, zlib.crc32(body)), 1);
    socket.send(packet, config.nrsPort, config.myAddress);
};
