# Connector privacy policy

Last updated: 29 December 2026

This policy covers the Planum connector at `mcp.planumatlas.com`, which draws brain structures inside a conversation with an assistant such as Claude. Joshua Duquette develops Planum and is responsible for the connector.

## What the connector receives

When the assistant draws a card, it sends:

- the names of the brain structures to draw;
- the side of the brain, if the question is about one;
- the language of the conversation.

The assistant also sends the name and version of its own software when it connects.

When the slider or a tap moves the MRI section, the card sends the position of the section and the names of the parts to outline.

When a conversation is reopened after an update of the connector, the card may send the names, the side and the language again to redraw the structures.

The connector does not receive the conversation, uploaded files, or the user's name, email address or account. It uses no cookies and asks for no sign-in.

## How it is used

The names are used to choose the shapes and the MRI section to return. Nothing is used for advertising, profiling or training models, and nothing is sold.

Selecting a part of the card gives its name to the assistant, so that a follow-up question can refer to it. This name does not pass through the connector's server.

## What is kept

The connector keeps no record of the structures requested. Requests are not logged. When an error occurs, a technical entry is kept for at most seven days. It can name the file that could not be read, such as an MRI section.

While a fault is being diagnosed, the developer may view technical details of requests as they arrive: time, network address, request headers and processing time. These are deleted once the fault is resolved.

## Who else processes data

- **Cloudflare** hosts the connector. It processes the network address of the computer that calls it and keeps usage totals, under its [privacy policy](https://www.cloudflare.com/privacypolicy/). Claude's web, desktop and mobile apps call the connector from Anthropic's servers, so this address is not the user's. A program that connects directly from a computer, such as Claude Code, shows that computer's address.
- **The assistant** handles the conversation under its own policy. For Claude, see [Anthropic's privacy policy](https://www.anthropic.com/legal/privacy).

No other party receives data from the connector.

## Links

**Open in Planum** opens planumatlas.com, and a definition can link to a published paper. Each site has its own practices. planumatlas.com counts visits with Cloudflare Web Analytics.

## Requests and contact

To ask about this policy, or about access, correction or deletion, write to Joshua Duquette at <joshua.duquette.1@ulaval.ca>.

## Changes

A change to this policy is published on this page with a new date.
