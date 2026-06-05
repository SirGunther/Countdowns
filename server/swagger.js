const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "Countdowns API",
    version: "1.0.0",
    description: "REST API for managing countdown events, notes, and event types.",
  },
  servers: [{ url: "http://localhost:3000" }],
  tags: [
    { name: "Events", description: "Countdown event CRUD operations" },
    { name: "Notes", description: "Event notes management" },
    { name: "Event Types", description: "Event type management" },
  ],
  paths: {
    "/api/events": {
      get: {
        tags: ["Events"],
        summary: "List all events",
        description: "Returns all events sorted soonest to latest.",
        responses: {
          200: {
            description: "Array of events",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Event" },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ["Events"],
        summary: "Create an event",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/EventInput" },
            },
          },
        },
        responses: {
          201: {
            description: "Created event",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Event" },
              },
            },
          },
          400: { description: "Missing required fields" },
        },
      },
    },
    "/api/events/{id}": {
      put: {
        tags: ["Events"],
        summary: "Replace an event",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/EventInput" },
            },
          },
        },
        responses: {
          200: {
            description: "Updated event",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Event" },
              },
            },
          },
          404: { description: "Event not found" },
        },
      },
      patch: {
        tags: ["Events"],
        summary: "Partially update an event",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/EventPatch" },
            },
          },
        },
        responses: {
          200: {
            description: "Updated event",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Event" },
              },
            },
          },
          404: { description: "Event not found" },
        },
      },
      delete: {
        tags: ["Events"],
        summary: "Delete an event",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          204: { description: "Deleted successfully" },
          404: { description: "Event not found" },
        },
      },
    },
    "/api/notes": {
      get: {
        tags: ["Notes"],
        summary: "List notes",
        description:
          "Returns all notes, optionally filtered by eventId query parameter.",
        parameters: [
          {
            name: "eventId",
            in: "query",
            required: false,
            schema: { type: "string" },
            description: "Filter notes by event ID",
          },
        ],
        responses: {
          200: {
            description: "Array of notes",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Note" },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ["Notes"],
        summary: "Create a note",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/NoteInput" },
            },
          },
        },
        responses: {
          201: {
            description: "Created note",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Note" },
              },
            },
          },
          400: { description: "Missing eventId or text" },
        },
      },
    },
    "/api/notes/{noteId}": {
      put: {
        tags: ["Notes"],
        summary: "Replace a note's text",
        parameters: [
          {
            name: "noteId",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["text"],
                properties: {
                  text: { type: "string", example: "Updated note text" },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Updated note",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Note" },
              },
            },
          },
          404: { description: "Note not found" },
        },
      },
      delete: {
        tags: ["Notes"],
        summary: "Delete a note",
        parameters: [
          {
            name: "noteId",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          204: { description: "Deleted successfully" },
          404: { description: "Note not found" },
        },
      },
    },
    "/api/event-types": {
      get: {
        tags: ["Event Types"],
        summary: "List all event types",
        responses: {
          200: {
            description: "Array of event type records",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/EventType" },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ["Event Types"],
        summary: "Create an event type",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name"],
                properties: {
                  name: { type: "string", example: "Anniversary" },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: "Normalized list of all types after insertion",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/EventType" },
                },
              },
            },
          },
          400: { description: "Invalid type name or reserved category" },
          409: { description: "Type already exists" },
        },
      },
    },
    "/api/event-types/{typeId}": {
      patch: {
        tags: ["Event Types"],
        summary: "Rename an event type",
        parameters: [
          {
            name: "typeId",
            in: "path",
            required: true,
            schema: { type: "string" },
            description: "Event type ID",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name"],
                properties: {
                  name: { type: "string", example: "Milestone" },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Normalized list of all types after rename",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/EventType" },
                },
              },
            },
          },
          400: { description: "Invalid name or reserved category" },
          404: { description: "Type not found" },
          409: { description: "Target name already exists" },
        },
      },
      delete: {
        tags: ["Event Types"],
        summary: "Delete an event type",
        parameters: [
          {
            name: "typeId",
            in: "path",
            required: true,
            schema: { type: "string" },
            description: "Event type ID",
          },
        ],
        responses: {
          200: {
            description: "Normalized list of remaining types",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/EventType" },
                },
              },
            },
          },
          400: { description: "Invalid name or reserved category" },
          404: { description: "Type not found" },
          409: { description: "Type is still in use by one or more events" },
        },
      },
    },
  },
  components: {
    schemas: {
      Event: {
        type: "object",
        properties: {
          id: { type: "string", example: "V1StGXR8_Z5jdHi6B-myT" },
          name: { type: "string", example: "Christmas" },
          date: {
            type: "string",
            format: "date",
            example: "2026-12-25",
          },
          type: { type: "string", example: "type_holiday" },
          typeName: { type: "string", example: "Holiday" },
          typeResolved: { type: "boolean", example: true },
          cadence: {
            type: "string",
            nullable: true,
            example: "yearly",
          },
          archived: { type: "boolean", example: false },
        },
      },
      EventInput: {
        type: "object",
        required: ["name", "date", "type"],
        properties: {
          name: { type: "string", example: "Christmas" },
          date: {
            type: "string",
            format: "date",
            example: "2026-12-25",
          },
          type: {
            type: "string",
            description: "Type ID (legacy type name values are also accepted).",
            example: "type_holiday",
          },
          cadence: {
            type: "string",
            nullable: true,
            example: "yearly",
          },
        },
      },
      EventPatch: {
        type: "object",
        description: "Any subset of event fields to update.",
        properties: {
          name: { type: "string" },
          date: { type: "string", format: "date" },
          type: {
            type: "string",
            description: "Type ID (legacy type name values are also accepted).",
          },
          cadence: { type: "string", nullable: true },
          archived: { type: "boolean" },
        },
      },
      EventType: {
        type: "object",
        properties: {
          id: { type: "string", example: "type_holiday" },
          name: { type: "string", example: "Holiday" },
        },
      },
      Note: {
        type: "object",
        properties: {
          noteId: { type: "string", example: "abc123" },
          eventId: { type: "string", example: "V1StGXR8_Z5jdHi6B-myT" },
          text: { type: "string", example: "Remember to buy gifts" },
          createdAt: {
            type: "string",
            format: "date-time",
            example: "2026-05-04T22:00:00.000Z",
          },
        },
      },
      NoteInput: {
        type: "object",
        required: ["eventId", "text"],
        properties: {
          eventId: { type: "string", example: "V1StGXR8_Z5jdHi6B-myT" },
          text: { type: "string", example: "Remember to buy gifts" },
        },
      },
    },
  },
};

export default swaggerSpec;
