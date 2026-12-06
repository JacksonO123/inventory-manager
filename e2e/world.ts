import { expect, type Page, type WebSocketRoute } from '@playwright/test';
import { browserAsset } from './browser';
import type {
  Org,
  Item,
  ReservationWithOptionalBorrowerDetails as Booking
} from '../apps/web/src/types/types';

const people = {
  owner: { id: 'owner', name: 'Owner', email: 'owner@example.test' },
  staff: { id: 'staff', name: 'Staff', email: 'staff@example.test' },
  member: { id: 'member', name: 'Ada', email: 'ada@example.test' },
  outsider: { id: 'outsider', name: 'Sam', email: 'sam@example.test' }
};
type Actor = keyof typeof people | 'guest';
type Role = 'super' | 'admin' | 'user';
export class InventoryWorld {
  orgs: Org[] = [
    { id: 11, name: 'Media Lab', path: 'media-lab', description: 'Equipment', svgDataUrl: null }
  ];
  items: Record<number, Item[]> = {
    11: [
      {
        id: 22,
        name: 'Camera',
        description: null,
        is_available: true,
        is_damaged: false,
        is_lent_out: false,
        svgDataUrl: null
      }
    ]
  };
  bookings: Booking[] = [];
  order = [11];
  roles = new Map<string, Role>([
    ['owner', 'super'],
    ['staff', 'admin']
  ]);
  members = new Map<number, Map<string, Role>>([
    [
      11,
      new Map([
        ['member', 'user'],
        ['staff', 'admin']
      ])
    ]
  ]);
  private sockets = new Map<WebSocketRoute, { actor: Actor; scopes: string[] }>();
  private tokens = new Map<string, string[]>();
  private failures = new Set<string>();
  private nextId = 100;
  private nextToken = 1;
  failOnce(operation: string) {
    this.failures.add(operation);
  }
  connected(actor: Actor) {
    return [...this.sockets.values()].some((client) => client.actor === actor);
  }
  disconnect(actor: Actor) {
    for (const [socket, client] of this.sockets)
      if (client.actor === actor) {
        this.sockets.delete(socket);
        socket.close({ code: 1001 });
      }
  }
  private publish(type: string, reservation: Booking, sender: Actor) {
    for (const [socket, client] of this.sockets) {
      if (client.actor === sender || !client.scopes.includes('org:' + reservation.orgId)) continue;
      socket.send(
        JSON.stringify({
          kind: 'reservation',
          type,
          orgId: reservation.orgId,
          itemId: reservation.itemId,
          reservation: this.visible(reservation, client.actor)
        })
      );
    }
  }
  private visible(event: Booking, actor: Actor) {
    if (this.roles.has(actor) || actor === event.borrower) return event;
    const { borrowerName, borrowerEmail, ...publicFields } = event;
    return publicFields;
  }
  async open(page: Page, actor: Actor, path: string) {
    const context = page.context();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2030-06-04T08:00:00Z'));
    await context.routeWebSocket('**/*', (socket) => {
      this.sockets.set(socket, {
        actor,
        scopes: this.tokens.get(new URL(socket.url()).searchParams.get('token')!) ?? []
      });
      socket.onClose(() => this.sockets.delete(socket));
    });
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://inventory.test') {
        if (route.request().isNavigationRequest()) {
          const person = actor === 'guest' ? null : people[actor];
          return route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><link rel="stylesheet" href="/route-app.css"><div id="root"></div><script>window.inventoryActor=${JSON.stringify(person)}</script><script src="/route-app.js"></script>`
          });
        }
        const asset = browserAsset(url.pathname);
        if (asset)
          return route.fulfill({
            contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
            body: asset
          });
        if (url.pathname.startsWith('/mock/')) {
          const op = url.pathname.slice(6);
          if (this.failures.delete(op))
            return route.fulfill({ status: 409, json: { message: 'Test conflict' } });
          try {
            if (op === 'signIn' && actor === 'guest') actor = 'member';
            if (op === 'signOut') actor = 'guest';
            const body = this.handle(actor, op, route.request().postDataJSON());
            if (op === 'item' && body === null)
              return route.fulfill({ status: 404, json: { message: 'Missing item' } });
            return route.fulfill({ json: body });
          } catch (error) {
            errors.push(String(error));
            return route.fulfill({ status: 500, json: { message: String(error) } });
          }
        }
      }
      errors.push(url.href);
      await route.abort();
    });
    await page.goto('https://inventory.test' + path);
    return () => expect(errors).toEqual([]);
  }
  private handle(
    actor: Actor,
    op: string,
    { body = {}, params = {} }: { body?: any; params?: any }
  ) {
    const role = this.roles.get(actor);
    const accessible = this.orgs.filter(
      (o) => role === 'super' || this.members.get(o.id)?.has(actor)
    );
    const org = accessible.find((o) => o.path === (params.orgPath ?? params.path ?? body.orgPath));
    const person = Object.values(people).find(
      (p) => p.email === (body.email ?? body.borrowerEmail)
    );
    const orgMembers = this.members.get(org?.id ?? -1);
    const listMembers = (kind: Role) =>
      Object.values(people)
        .filter((p) => orgMembers?.get(p.id) === kind)
        .map((p) => ({ userId: p.id, email: p.email }));
    const booking = this.bookings.find((b) => Number(b.id) === body.reservationId);
    switch (op) {
      case 'signOut':
      case 'signIn':
        return {};
      case 'role':
        return { admin: role === 'admin', superAdmin: role === 'super' };
      case 'isSuper':
        return { isAdmin: role === 'super' };
      case 'orgs':
      case 'myOrgs':
        return accessible;
      case 'org':
        return { org: org ?? null };
      case 'order':
        return this.order;
      case 'positions':
        this.order = body.positions;
        return {};
      case 'adminOrgInfo':
        return accessible.map((org) => ({ org, items: this.items[org.id] ?? [] }));
      case 'items':
        return accessible.map((org) => ({ orgId: org.id, items: this.items[org.id] ?? [] }));
      case 'item':
        return (this.items[org?.id ?? -1] ?? []).find((i) => i.id === params.id) ?? null;
      case 'createOrg': {
        const id = this.nextId++;
        this.orgs.unshift({ ...body, id });
        this.order.unshift(id);
        this.members.set(id, new Map());
        return { id };
      }
      case 'updateOrg':
        Object.assign(
          this.orgs.find((o) => o.id === body.id)!,
          body
        );
        return {};
      case 'deleteOrg':
        this.orgs = this.orgs.filter((o) => o.id !== body.id);
        this.order = this.order.filter((id) => id !== body.id);
        return {};
      case 'createItem': {
        const id = this.nextId++;
        const item = { ...body, id, is_lent_out: false };
        (this.items[body.orgId] ??= []).push(item);
        return item;
      }
      case 'editItem':
      case 'lent':
        Object.assign(
          Object.values(this.items)
            .flat()
            .find((i) => i.id === params.id)!,
          body
        );
        return {};
      case 'deleteItem':
        for (const id of Object.keys(this.items))
          this.items[+id] = this.items[+id].filter((i) => i.id !== params.id);
        return {};
      case 'adminMembers':
        return listMembers('admin');
      case 'userMembers':
        return listMembers('user');
      case 'valid':
        return {
          valid: !!person && !orgMembers?.has(person.id),
          error: 'Unknown or existing member'
        };
      case 'addUser':
      case 'addAdmin':
        orgMembers!.set(person!.id, op === 'addUser' ? 'user' : 'admin');
        return { userId: person!.id };
      case 'removeUser':
      case 'removeAdmin':
        orgMembers!.delete(body.userId);
        return {};
      case 'admins':
      case 'superAdmins':
        return {
          admins: Object.values(people)
            .filter((p) => this.roles.get(p.id) === (op === 'admins' ? 'admin' : 'super'))
            .map((p) => ({ email: p.email, userId: p.id }))
        };
      case 'validSuper':
      case 'validAdmin': {
        if (!person) return { status: 'no_user_exists' };
        const existing = this.roles.get(person.id);
        if (existing === 'super')
          return { status: op === 'validSuper' ? 'super_admin_exists' : 'user_is_super_admin' };
        if (existing === 'admin')
          return { status: op === 'validAdmin' ? 'admin_exists' : 'user_is_admin' };
        return { status: 'success' };
      }
      case 'memberships':
      case 'membershipsByEmail':
        return this.orgs
          .filter((o) => this.members.get(o.id)?.has(body.userId ?? person?.id))
          .map((o) => o.name);
      case 'promote':
      case 'grantSuper': {
        const id = body.userId ?? person!.id;
        this.roles.set(id, 'super');
        for (const m of this.members.values()) m.delete(id);
        return { userId: id };
      }
      case 'grant':
      case 'demote': {
        const id = body.userId ?? person!.id;
        this.roles.set(id, 'admin');
        return { userId: id };
      }
      case 'revoke':
      case 'revokeSuper':
        this.roles.delete(body.userId);
        return {};
      case 'userExists':
        return { exists: !!person };
      case 'events':
      case 'orgEvents':
      case 'orgBookings':
        return this.bookings
          .filter(
            (b) =>
              b.orgId === (org?.id ?? params.orgId) &&
              (!params.itemId || b.itemId === params.itemId) &&
              (!body.start ||
                (+new Date(b.end) > Date.parse(body.start) &&
                  +new Date(b.start) < Date.parse(body.end)))
          )
          .map((b) => this.visible(b, actor));
      case 'book': {
        const event = {
          ...body.event,
          id: String(this.nextId++),
          borrower: person!.id,
          borrowerName: person!.name,
          borrowerEmail: person!.email
        };
        this.bookings.push(event);
        this.publish('created', event, actor);
        return event;
      }
      case 'accept':
      case 'move':
      case 'cancel': {
        if (!booking) throw Error('Unknown reservation ' + body.reservationId);
        if (op === 'move') {
          booking.start = new Date(body.start);
          booking.end = new Date(body.end);
          if (+booking.end - +booking.start > 4 * 3600000) booking.status = 'pending';
        } else booking.status = op === 'accept' ? 'accepted' : 'canceled';
        this.publish(op === 'cancel' ? 'deleted' : 'updated', booking, actor);
        return booking;
      }
      case 'qrCheckout': {
        const target = this.bookings.find((b) => Number(b.id) === body.reservationId)!;
        const item = this.items[target.orgId].find((i) => i.id === target.itemId)!;
        item.is_lent_out = true;
        return {};
      }
      case 'token': {
        const token = String(this.nextToken++);
        this.tokens.set(token, body.scopes);
        return { token };
      }
      default:
        throw Error('Unhandled operation ' + op);
    }
  }
}

export function seedBooking(
  world: InventoryWorld,
  status: Booking['status'] = 'accepted',
  start = '2030-06-05T09:00:00Z',
  end = '2030-06-05T09:30:00Z'
) {
  const booking: Booking = {
    id: String(31 + world.bookings.length),
    borrower: 'member',
    borrowerName: 'Ada',
    borrowerEmail: people.member.email,
    orgId: 11,
    itemId: 22,
    allDay: false,
    status,
    start: new Date(start),
    end: new Date(end)
  };
  world.bookings.push(booking);
  return booking;
}
