import { beforeEach, describe, it } from "node:test";
import { assertSpyCall, assertSpyCalls, returnsNext, spy, stub } from "../../util/test-mocks.ts";
import { Context, testing } from "../../http/context.ts";

const { createMockContext } = testing;
import { FrTranslations } from "../../i18n/translatable.ts";
import { FakeErrorReporter } from "../error-reporter.ts";
import { JwtServiceImpl } from "../jwt-service.ts";
import { BaseAuthenticator } from "../authenticator.ts";
import {
  assertBodyEquals,
  assertStatusEquals,
  simpleStubAsync,
  spyContext,
} from "../../util/test-utils.ts";

const $t = new FrTranslations();
const jwtService = await JwtServiceImpl.newInstance("secret");
const errorReporter = new FakeErrorReporter();
let currentSessionVersion = "test-session-version";
const sessionVersionStore = {
  selectSessionVersion: () => Promise.resolve(currentSessionVersion),
};
const authenticator = new BaseAuthenticator(jwtService, errorReporter, sessionVersionStore);

let mockContext: Context;

describe("authenticator#let", () => {
  beforeEach(() => {
    currentSessionVersion = "test-session-version";
    mockContext = createMockContext({
      headers: [["Authorization", "Bearer zepuifgo"]],
    });
  });

  it("can retrieve account id & pass it to execution block", async () => {
    const verifySpy = simpleStubAsync(jwtService, "verify", {
      account_id: "1",
    });
    const callbackSpy = spy(() => Promise.resolve());

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCall(verifySpy, 0, { args: ["zepuifgo"] });
      assertSpyCall(callbackSpy, 0, { args: [1, "zepuifgo"] });

      // response should not be touched if everything is going ok
      assertStatusEquals(mockContext, 404);
      assertBodyEquals(mockContext, undefined);
    });
  });

  it("should escape if authorization is wrongly formatted", async () => {
    const verifySpy = spy(jwtService, "verify");
    const callbackSpy = spy(() => Promise.resolve());

    mockContext = createMockContext({ headers: [["Authorization", "Bearer"]] });

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCalls(verifySpy, 0);
      assertSpyCalls(callbackSpy, 0);
      assertStatusEquals(mockContext, 401);
      assertBodyEquals(mockContext, { message: $t.unauthorized });
    });
  });

  it("should escape if authorization header is missing", async () => {
    const verifySpy = simpleStubAsync(jwtService, "verify", {
      account_id: "1",
    });
    const callbackSpy = spy(() => Promise.resolve());

    mockContext = createMockContext();

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCalls(verifySpy, 0);
      assertSpyCalls(callbackSpy, 0);
      assertStatusEquals(mockContext, 401);
      assertBodyEquals(mockContext, { message: $t.unauthorized });
    });
  });

  it("should escape if accountId is not a number", async () => {
    const verifySpy = simpleStubAsync(jwtService, "verify", "a");
    const callbackSpy = spy(() => Promise.resolve());

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCalls(verifySpy, 1);
      assertSpyCalls(callbackSpy, 0);
      assertStatusEquals(mockContext, 401);
      assertBodyEquals(mockContext, { message: $t.unauthorized });
    });
  });

  it("should reject a token revoked by a session version change", async () => {
    const verifySpy = simpleStubAsync(jwtService, "verify", {
      account_id: "1",
      session_version: "old-session-version",
    });
    const callbackSpy = spy(() => Promise.resolve());

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCalls(callbackSpy, 0);
      assertStatusEquals(mockContext, 401);
      assertBodyEquals(mockContext, { message: $t.unauthorized });
    });
  });

  it("should accept a legacy token until the account session is rotated", async () => {
    currentSessionVersion = "legacy";
    const verifySpy = stub(
      jwtService,
      "verify",
      returnsNext([Promise.resolve({ account_id: "1" })]),
    );
    const callbackSpy = spy(() => Promise.resolve());

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCalls(callbackSpy, 1);
    });
  });

  it("should escape if verify throws", async () => {
    const verifySpy = stub(
      jwtService,
      "verify",
      returnsNext([Promise.reject()]),
    );
    const callbackSpy = spy(() => Promise.resolve());

    await authenticator.let(mockContext, $t, callbackSpy);

    spyContext([verifySpy], () => {
      assertSpyCalls(verifySpy, 1);
      assertSpyCalls(callbackSpy, 0);
      assertStatusEquals(mockContext, 401);
      assertBodyEquals(mockContext, { message: $t.unauthorized });
    });
  });
});
