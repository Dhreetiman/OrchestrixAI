from abc import ABC, abstractmethod
from typing import Any, TypedDict


class GraphState(TypedDict, total=False):
    session_id: str
    query: str
    plan: list[str]
    search_results: list[dict[str, Any]]
    summary: str
    claims: list[dict[str, Any]]
    citations: list[dict[str, Any]]
    report: str
    error: str | None


class Agent(ABC):
    """Base class for agents. Each agent reads from and returns a GraphState patch."""

    name: str
    label: str

    @abstractmethod
    async def run(self, state: GraphState) -> GraphState: ...
