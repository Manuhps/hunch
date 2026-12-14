import { Room } from './Room.js';

// No 0/O or 1/I, so codes are easy to read aloud and type on a phone.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  constructor({ bank, config, rng = Math.random, now = Date.now, onRoomChange = () => {} }) {
    this.bank = bank;
    this.config = config;
    this.rng = rng;
    this.now = now;
    this.onRoomChange = onRoomChange;
    this.rooms = new Map();
    this.emptySince = new Map(); // code -> timestamp when the last player left
  }

  generateCode(length = 4) {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < length; i++) code += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    return this.generateCode(length + 1);
  }

  create() {
    const code = this.generateCode();
    const room = new Room({
      code,
      bank: this.bank,
      config: this.config,
      rng: this.rng,
      now: this.now,
      onChange: () => this.onRoomChange(room),
    });
    this.rooms.set(code, room);
    return room;
  }

  get(code) {
    return this.rooms.get(String(code ?? '').trim().toUpperCase());
  }

  /** Removes rooms that have had nobody connected for longer than roomTtlMs. */
  sweep() {
    const now = this.now();
    for (const [code, room] of this.rooms) {
      if (room.connectedPlayers().length > 0) {
        this.emptySince.delete(code);
        continue;
      }
      if (!this.emptySince.has(code)) this.emptySince.set(code, now);
      if (now - this.emptySince.get(code) >= this.config.roomTtlMs) {
        room.destroy();
        this.rooms.delete(code);
        this.emptySince.delete(code);
      }
    }
  }

  startSweeper(intervalMs = 30_000) {
    const handle = setInterval(() => this.sweep(), intervalMs);
    handle.unref?.();
    return () => clearInterval(handle);
  }
}
