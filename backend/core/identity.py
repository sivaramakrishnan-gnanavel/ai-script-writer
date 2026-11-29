from contextvars import ContextVar

member = ContextVar("member", default="local")
