/** DI tokens for infrastructure objects (the port tokens live in src/ports). */
export const ENV = Symbol('Env');
export const REDIS = Symbol('Redis');
export const INBOUND = Symbol('InboundMessagePort');
export const WEBHOOK_SECRET = Symbol('ChatwootWebhookSecret');
export const TURN_QUEUE_TOKEN = Symbol('TurnQueue');
export const LANGGRAPH_ENGINE = Symbol('LangGraphEngine');
