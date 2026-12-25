# ৫০. NestJS: সাজানো বড় বাড়ি

> **এই অধ্যায় শেষে পারবেন:** NestJS-এর module, controller, provider আর guard চিনতে, একটি ছোট API বানাতে, আর কখন Nest মানায় বুঝতে।
>
> **আগে জানা দরকার:** [কাঠামো](./code-structure), [Node.js-এ TypeScript](./typescript)

## গল্প দিয়ে শুরু

Express হলো খালি জমি: ঘর কোথায়, রান্নাঘর কোথায়, আপনি ঠিক করেন। দশটি দল দশ রকম বাড়ি বানায়। NestJS হলো **তৈরি নকশার বাড়ি**: রান্নাঘর সবসময় এখানে, বিদ্যুৎ সবসময় এই দেয়ালে। নতুন মিস্ত্রি এসেই কাজ ধরতে পারেন। তবে একটি চায়ের টং বানাতে ছয়তলার নকশা লাগে না।

## সহজ করে ভাবুন: চেনা জিনিস, নতুন নাম

| [আগের অধ্যায়ে](./code-structure) | NestJS-এ |
| --- | --- |
| Route | `@Controller()` |
| Service | `@Injectable()` provider |
| `app.js`-এ জোড়া | `@Module()`, Nest নিজে জোড়ে |
| Middleware `mustLogin` | Guard |
| `bodyOf(schema)` | Pipe |
| Error handler | Exception filter |
| সময় মাপা, উত্তর বদলানো | Interceptor |

## কোডে দেখি

### ১. শুরু

```bash
npx --yes @nestjs/cli new shop -p npm --skip-git --no-observe --skip-skills --no-interactive >/dev/null
cd shop
npm install zod
```

NestJS 12 (২০২৬) default হিসেবে ESM, Vitest আর oxlint দেয়। পুরোনো লেখায় CommonJS, Jest আর `class-validator` দেখবেন; সেগুলোও চলে।

```bash
npx nest generate module orders
npx nest generate service orders --no-spec
npx nest generate controller orders --no-spec
```

```bash
ls src src/orders
```

```text [আউটপুট]
src:
app.controller.spec.ts
app.controller.ts
app.module.ts
app.service.ts
main.ts
orders

src/orders:
orders.controller.ts
orders.module.ts
orders.service.ts
```

### ২. Service, controller, module

```bash
cat > src/orders/orders.service.ts <<'END'
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

export type Order = { id: number; item: string; count: number; status: 'new' | 'cancelled' };

@Injectable()
export class OrdersService {
  private readonly orders = new Map<number, Order>();

  add(input: Pick<Order, 'item' | 'count'>): Order {
    const order: Order = { id: this.orders.size + 1, status: 'new', ...input };
    this.orders.set(order.id, order);
    return order;
  }

  find(id: number): Order {
    const order = this.orders.get(id);
    if (!order) throw new NotFoundException('no such order');
    return order;
  }

  cancel(id: number): Order {
    const order = this.find(id);
    if (order.status !== 'new') throw new ConflictException('already cancelled');
    order.status = 'cancelled';
    return order;
  }
}
END

cat > src/orders/owner.guard.ts <<'END'
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

@Injectable()
export class OwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    // Only for learning. A real app reads the session here.
    return context.switchToHttp().getRequest<Request>().headers['x-role'] === 'owner';
  }
}
END

cat > src/orders/orders.controller.ts <<'END'
import { Body, Controller, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { OrdersService } from './orders.service.js';
import { OwnerGuard } from './owner.guard.js';

const NewOrder = z.strictObject({ item: z.string().min(1), count: z.int().min(1).max(20).default(1) });

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  add(@Body({ schema: NewOrder }) body: z.infer<typeof NewOrder>) {
    return this.orders.add(body);
  }

  @Get(':id')
  find(@Param('id', ParseIntPipe) id: number) {
    return this.orders.find(id);
  }

  @Post(':id/cancel')
  @UseGuards(OwnerGuard)
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.orders.cancel(id);
  }
}
END

cat > src/main.ts <<'END'
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
app.useGlobalPipes(new StandardSchemaValidationPipe());
app.enableShutdownHooks();
await app.listen(process.env.PORT ?? 3000);
END
```

```bash
cat src/orders/orders.module.ts
npm run build 2>&1 | tail -1
```

```text [আউটপুট]
import { Module } from '@nestjs/common';
import { OrdersService } from './orders.service.js';
import { OrdersController } from './orders.controller.js';

@Module({
  providers: [OrdersService],
  controllers: [OrdersController]
})
export class OrdersModule {}
```

`constructor(private readonly orders: OrdersService)`: আপনি শুধু **চাইলেন**, Nest বানিয়ে দিল। Module-এর `providers` তালিকা থেকে সে জানে কোথায় পাবে। Service বলে `NotFoundException`, Nest তা ৪০৪ বানায়।

### ৩. চালানো

Decorator Node মুছতে পারে না, তাই এখানে **build লাগে**: `npm run start:dev` save-এ নিজে আবার build করে।

```bash [Terminal ১]
cd shop && node dist/main.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/orders -d '{"item":"tea"}'
api localhost:3000/orders -d '{"item":"","price":1}'
api localhost:3000/orders/abc
api localhost:3000/orders/9
api -X POST localhost:3000/orders/1/cancel
api -X POST -H 'x-role: owner' localhost:3000/orders/1/cancel
```

```text [আউটপুট]
{"id":1,"status":"new","item":"tea","count":1} [201]
{"message":["item: Too small: expected string to have >=1 characters","Unrecognized key: \"price\""],"error":"Bad Request","statusCode":400} [400]
{"message":"Validation failed (numeric string is expected)","error":"Bad Request","statusCode":400} [400]
{"message":"no such order","error":"Not Found","statusCode":404} [404]
{"message":"Forbidden resource","error":"Forbidden","statusCode":403} [403]
{"id":1,"status":"cancelled","item":"tea","count":1} [201]
```

## Request-এর পথ

```mermaid
flowchart LR
  R[Request] --> M[Middleware] --> G[Guard<br/>ঢুকতে পারবে?] --> I[Interceptor<br/>আগে] --> P[Pipe<br/>ঠিক আছে?] --> C[Controller] --> S[Service]
  C --> I2[Interceptor<br/>পরে] --> O[Response]
```

যেকোনো ধাপে `throw` করলে exception filter ধরে।

**Test-এ আসল লাভ:** একটি অংশ বদলে দেওয়া সহজ।

```bash
cat > src/orders/orders.spec.ts <<'END'
import { Test } from '@nestjs/testing';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

it('asks the service', async () => {
  const add = vi.fn(() => ({ id: 7 }));
  const module = await Test.createTestingModule({ controllers: [OrdersController], providers: [OrdersService] })
    .overrideProvider(OrdersService)
    .useValue({ add })
    .compile();
  expect(module.get(OrdersController).add({ item: 'tea', count: 2 })).toEqual({ id: 7 });
  expect(add).toHaveBeenCalledWith({ item: 'tea', count: 2 });
});
END
```

```bash
npx vitest run src/orders 2>&1 | grep -E 'Tests'
```

```text [আউটপুট]
      Tests  1 passed (1)
```

| Nest নিন | Express বা Fastify-ই থাক |
| --- | --- |
| বড় দল, অনেক module, লম্বা জীবন | ছোট API, একজন-দুজন |
| সবাই এক নিয়মে লিখুক চান | হালকা ও দ্রুত শুরু |
| GraphQL, queue, WebSocket, সব এক ধাঁচে | প্রতিটি অংশ নিজে বাছতে চান |

## বলুন তো, চালু হচ্ছে না কেন?

`Nest can't resolve dependencies of the PaymentsService (?). Please make sure that the argument OrdersService at index [0] is available in the PaymentsModule module.`

::: details উত্তর দেখুন
`PaymentsModule` জানে না `OrdersService` কোথায়। দুই কাজ: `OrdersModule`-এ `exports: [OrdersService]`, আর `PaymentsModule`-এ `imports: [OrdersModule]`। `PaymentsModule`-এর `providers`-এ `OrdersService` লিখে "সারাবেন" না: তাতে **দ্বিতীয়** একটি তৈরি হয়, যার ভেতরের অবস্থা আলাদা।
:::

## সাধারণ ভুল

**১. `import type { OrdersService }` constructor-এর জন্য।** চলার সময় class-টিই নেই, Nest চিনতে পারে না। সাধারণ `import`।

**২. `@Injectable({ scope: Scope.REQUEST })` সবখানে।** প্রতি request-এ সব নতুন করে বানায়। দরকার হলে `AsyncLocalStorage`।

**৩. দুই module একে অন্যকে import, `forwardRef`।** কাজ চলে, কিন্তু ভাগটিই ভুল। তৃতীয় module বা event।

## পাঁচ লাইনে সারাংশ

1. Module জোড়ে, controller শোনে, provider করে।
2. Constructor-এ চান, Nest এনে দেয়।
3. Guard ঢোকায়, pipe যাচাই করে।
4. Decorator আছে, তাই build লাগে।
5. অন্য module-এর জিনিস পেতে exports ও imports।

## নিজেকে যাচাই করুন

**১. Nest-এর নিচে কী?**

::: details উত্তর
Express, চাইলে Fastify (`@nestjs/platform-fastify`)।
:::

**২. Database?**

::: details উত্তর
Prisma বা Drizzle একটি provider হিসেবে, বা `@nestjs/typeorm`, `@nestjs/mongoose`।
:::

**৩. শিখব কখন?**

::: details উত্তর
Express-এ একটি পূর্ণ API বানানোর পরে। তখন বুঝবেন Nest কোন কষ্ট কমায়।
:::

## হাতে-কলমে

একটি interceptor লিখুন যা প্রতি সফল উত্তরকে `{ data: ... }`-তে মোড়ে।

::: details সমাধান
```bash
cat > src/wrap.interceptor.ts <<'END'
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { map } from 'rxjs';

@Injectable()
export class WrapInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map((data: unknown) => ({ data })));
  }
}
END
sed -i "s/^app.enableShutdownHooks/app.useGlobalInterceptors(new WrapInterceptor());\n&/; 1i import { WrapInterceptor } from './wrap.interceptor.js';" src/main.ts
npm run build >/dev/null
PORT=3010 node dist/main.js &
sleep 2
curl localhost:3010/orders -H 'content-type: application/json' -d '{"item":"tea"}'; echo
kill %1
```

```text [আউটপুট]
{"data":{"id":1,"status":"new","item":"tea","count":1}}
```
:::

## রিভিশন

- Module, controller, provider: কার কী কাজ?
- Request-এর পথ বলুন, guard থেকে service
- `can't resolve dependencies` দেখলে কোথায় তাকান?
