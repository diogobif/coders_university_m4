# Business Context

## Product Summary

This project is a platform for managing custom AI agents that act as domain experts for specific business roles.

## Core Concept

Users create and operate specialized agents that analyze information and perform work from a role-specific perspective. Examples:

- **CEO Expert** — analyzes business context and supports executive decision-making.
- **CMO Expert** — analyzes marketing context and supports growth/brand decisions.
- **CTO Expert** — analyzes technical context and supports engineering/technology decisions.

## Data Sources

Agents should be able to consume external data from connected sources to perform their tasks. Planned/expected connectors include:

- Notion
- Google Drive
- PDF files
- Markdown files
- Confluence
- Jira
- Linear
- ClickUp
- Google Docs
- Google Sheets

## Product Implication

The platform's value depends on two capabilities:

1. **Reliable ingestion of external context** from business tools and documents.
2. **Role-specific agent workflows** that turn that context into actionable outputs.

All feature work should preserve this core model: connect data sources -> provide context to experts -> produce role-relevant results.
