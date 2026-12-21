/**
 * Gestão das salas em memória: cria salas com códigos únicos, encontra-as pelo código e apaga as que
 * ficam vazias durante muito tempo, para a memória não crescer sem limite.
 */
import { GameError, Room } from './Room.js';

// Sem 0/O nem 1/I, para os códigos serem fáceis de ler em voz alta e de escrever no telemóvel.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  constructor({ bank, config, rng = Math.random, now = Date.now, onRoomChange = () => {} }) {
    this.bank = bank;
    this.config = config;
    this.rng = rng;
    this.now = now;
    this.onRoomChange = onRoomChange;
    this.rooms = new Map();
    this.emptySince = new Map(); // código para instante em que o último jogador saiu
  }

  /** Código de 4 caracteres ainda não usado; se houver demasiadas colisões, passa a ter mais um carácter. */
  generateCode(length = 4) {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < length; i++) code += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    return this.generateCode(length + 1);
  }

  /** Cria uma sala nova; recusa se o limite global de salas ativas em memória for atingido. */
  create() {
    const maxRooms = this.config?.maxRooms;
    if (typeof maxRooms === 'number' && maxRooms > 0 && this.rooms.size >= maxRooms) {
      throw new GameError('SERVER_FULL', 'O servidor atingiu o limite de salas ativas. Tenta novamente dentro de momentos.');
    }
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

  /** Procura a sala pelo código, aceitando minúsculas e espaços, porque o código é escrito à mão no telemóvel. */
  get(code) {
    return this.rooms.get(String(code ?? '').trim().toUpperCase());
  }

  /** Remove as salas que estão sem ninguém ligado há mais de roomTtlMs. */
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

  /** Corre a limpeza periodicamente; devolve uma função para a parar. */
  startSweeper(intervalMs = 30_000) {
    const handle = setInterval(() => this.sweep(), intervalMs);
    handle.unref?.();
    return () => clearInterval(handle);
  }
}
