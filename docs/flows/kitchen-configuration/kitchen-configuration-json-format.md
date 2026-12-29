# Kitchen Configuration - JSON Format

The `content` of a kitchen configuration is a JSON document described by `kitchen-configuration.schema.json` (JSON Schema draft-07, validated with Ajv) and by the domain rules of `kitchen-configuration.domain.js`. This is the format required by WEB06, consumed by the 3D viewer (VIS02 to VIS04) and exposed to the AI scheduling service (BCK13).

A configuration stored in the Back-End has this shape (the `content` is the document described here):

```json
{
  "id": "<ObjectId>",
  "name": "Standard Layout",
  "isActive": false,
  "content": {
    "dimensions": {},
    "walls": [],
    "elements": [],
    "layoutVersion": 1,
    "layoutHistory": [],
    "resourceConfigVersion": 1,
    "resourceConfigHistory": [],
    "operationalResources": [],
    "preparationDefinitions": [],
    "preparationRuleVersions": [],
    "resourceAvailabilityOverrides": []
  }
}
```

## Structure

```mermaid
classDiagram
    class Content {
        dimensions : Dimensions [required]
        walls : Wall[] [required, at least 1]
        floor : Floor [required by the domain]
        assemblyLine : AssemblyLinePlacement [optional]
        elements : Element[] [required]
        layoutVersion : integer >= 1 [system-maintained, WEB10]
        layoutHistory : KitchenLayoutSnapshot[] [system-maintained, WEB10]
        resourceConfigVersion : integer >= 1 [system-maintained, A3]
        resourceConfigHistory : ResourceConfigSnapshot[] [system-maintained, A3]
        operationalResources : OperationalResource[] [optional, BCK13.1]
        preparationDefinitions : PreparationDefinition[] [optional, BCK13.2]
        preparationRuleVersions : PreparationRuleVersion[] [optional, BCK13.3]
        resourceAvailabilityOverrides : ResourceAvailabilityOverride[] [optional, BCK13.4]
    }
    class Dimensions {
        width : number, greater than 0, at most 50 [required]
        length : number, greater than 0, at most 50 [required]
        height : number, greater than 0, at most 5 [required]
    }
    class Floor {
        material : Material [required by the domain]
    }
    class AssemblyLinePlacement {
        configurationId : ObjectId [required]
        position : Vector3, inside the kitchen [required]
        rotation : Vector3 [required]
    }
    class Element {
        id : string, min length 1, unique [required]
        type : one of equipment, assembly-line, decoration, tool [required]
        model : one of work-table, fridge, shelves, cabinet, ingredient-bins, dough-trays [optional]
        modelReference : URL or path [optional, procedural without it]
        position : Vector3, inside the kitchen [required]
        rotation : Vector3 [required]
        scale : Vector3, each greater than 0 and not larger than the kitchen [required]
        material : Material [required by the domain]
    }
    class Material {
        colorMap : URL or path [required by the domain]
        roughnessMap : URL or path
        bumpMap : URL or path
        normalMap : URL or path
        color : "#RRGGBB" [optional]
        roughness : 0..1 [optional]
        metalness : 0..1 [optional]
        repeat : x, y greater than 0 [optional]
    }
    class Wall {
        id : string, unique [required]
        start : x, z on the floor (+ thickness/2) [required]
        end : x, z on the floor (+ thickness/2), not equal to start [required]
        thickness : greater than 0, at most 1 [required]
        height : greater than 0, at most the kitchen height [required]
        material : Material [required by the domain]
    }
    class OperationalResource {
        id : string, unique [required]
        type : ASSEMBLY_EMPLOYEE or OVEN [required]
        capacity : integer >= 1 (1 for ASSEMBLY_EMPLOYEE) [required]
        availability : boolean [required]
        elementId : string, existing 3D element id [optional]
    }
    class PreparationDefinition {
        id : string, unique [required]
        name : string [required]
        stage : ASSEMBLY or COOKING [required]
        durationSeconds : integer >= 0 or null [optional]
        requiredResourceType : ASSEMBLY_EMPLOYEE or OVEN [required]
        resourceIds : string[] [optional]
        componentTypeIds : ObjectId[] [optional]
        dependsOn : string[], acyclic [optional]
    }
    class PreparationRuleVersion {
        version : integer >= 1, strictly increasing, immutable [required]
        effectiveFrom : ISO-8601 date-time [required]
        notes : string [optional]
        sizeRules : SizePreparationRule[] [required, min 1]
    }
    class SizePreparationRule {
        pizzaSizeId : ObjectId, active size with BASE_DOUGH [required]
        assemblyRule : AssemblyTimingRule [required]
        cookingRule : CookingTimingRule [required]
    }
    class CookingTimingRule {
        baseDurationSeconds : integer >= 0, one dough unit, no toppings [required]
        perDoughUnitSeconds : integer >= 0, per dough unit above one [required]
        perToppingEntrySeconds : integer >= 0, per topping BOM entry [required]
    }
    class ResourceAvailabilityOverride {
        id : string, unique, immutable [required]
        resourceId : string, existing operationalResource id [required]
        available : boolean [required]
        effectiveCapacity : integer >= 0 [optional, defaults to 0 when available=false]
        reason : string, non-blank [required]
        effectiveAt : ISO-8601 date-time [optional]
        startAt : ISO-8601 date-time [optional]
        endAt : ISO-8601 date-time, after startAt [optional]
        recordedBy : string [system-populated]
        recordedAt : ISO-8601 date-time [system-populated]
        correlationId : string [optional, sanitized]
    }
    class Vector3 {
        x : number
        y : number
        z : number
    }
    Content *-- Dimensions
    Content *-- Floor
    Content *-- "1..*" Wall
    Wall *-- Material
    Content *-- "0..1" AssemblyLinePlacement
    Content *-- "0..*" Element
    Content *-- "0..*" OperationalResource
    Content *-- "0..*" PreparationDefinition
    Content *-- "0..*" PreparationRuleVersion
    PreparationRuleVersion *-- "1..*" SizePreparationRule
    SizePreparationRule *-- CookingTimingRule
    Content *-- "0..*" ResourceAvailabilityOverride
    Floor *-- Material
    Element *-- Material
    Element *-- Vector3 : position, rotation, scale
```

| Property                                             | Type                           | Rule                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dimensions.width`, `length`, `height`               | number                         | Required, strictly greater than 0 (metres); `width` and `length` at most 50, `height` at most 5                                                                                                                                                                                                                           |
| `walls`                                              | Wall[]                         | Required, at least one wall. Each wall is a straight segment seen from above: its centre line goes from `start` to `end` and the 3D viewer builds it as a box with its `thickness` and `height` (VIS04)                                                                                                                   |
| `walls[].id`                                         | string                         | Required, **unique** among the walls (domain rule)                                                                                                                                                                                                                                                                        |
| `walls[].start`, `walls[].end`                       | `{x, z}`                       | Required, on the kitchen floor or at most half the wall `thickness` outside it, so the inner face can follow the floor edge; different from each other (domain rule)                                                                                                                                                      |
| `walls[].thickness`                                  | number                         | Required, greater than 0 and at most 1 (metres)                                                                                                                                                                                                                                                                           |
| `walls[].height`                                     | number                         | Required, greater than 0 and at most `dimensions.height` (domain rule)                                                                                                                                                                                                                                                    |
| `walls[].material`                                   | Material                       | Required with textures (domain rule, VIS04/WEB04)                                                                                                                                                                                                                                                                         |
| `floor.material`                                     | Material                       | Required with textures (domain rule, VIS04/WEB04)                                                                                                                                                                                                                                                                         |
| `assemblyLine.configurationId`                       | string                         | 24-hex ObjectId of an assembly line configuration (WEB06)                                                                                                                                                                                                                                                                 |
| `assemblyLine.position`                              | `{x, y, z}`                    | Inside the kitchen (domain rule, see below)                                                                                                                                                                                                                                                                               |
| `elements[].id`                                      | string                         | Required, at least 1 character, **unique** within the configuration (domain rule)                                                                                                                                                                                                                                         |
| `elements[].type`                                    | string                         | Required, one of `equipment`, `assembly-line`, `decoration`, `tool`                                                                                                                                                                                                                                                       |
| `elements[].model`                                   | string                         | Optional; one of `work-table`, `fridge`, `shelves`, `cabinet`, `ingredient-bins`, `dough-trays`: procedural kitchen furniture for `decoration` and `tool` elements, built at the size given by `scale` ([VIS02](../kitchen-layout/README.md#models-by-element))                                                           |
| `elements[].modelReference`                          | string                         | Optional; when present, absolute `http(s)` URL or root-relative path. Without it the element is drawn procedurally                                                                                                                                                                                                        |
| `elements[].position`                                | `{x, y, z}`                    | Required, inside the kitchen (domain rule)                                                                                                                                                                                                                                                                                |
| `elements[].rotation`                                | `{x, y, z}`                    | Required, numbers (degrees)                                                                                                                                                                                                                                                                                               |
| `elements[].scale`                                   | `{x, y, z}`                    | Required, strictly greater than 0 and at most the kitchen size on the same axis (domain rule)                                                                                                                                                                                                                             |
| `elements[].material`                                | Material                       | Required with textures (domain rule, VIS04/WEB04)                                                                                                                                                                                                                                                                         |
| `material.colorMap`                                  | string                         | Required, asset reference                                                                                                                                                                                                                                                                                                 |
| `material.roughnessMap`, `bumpMap`, `normalMap`      | string                         | At least one of them, asset references                                                                                                                                                                                                                                                                                    |
| `material.color`, `roughness`, `metalness`, `repeat` |                                | Optional                                                                                                                                                                                                                                                                                                                  |
| `layoutVersion`, `layoutHistory[]` | integer, Snapshot[] | System-maintained immutable versions of `dimensions`, `walls`, `floor`, `elements` and `assemblyLine` (WEB10, [ADR-0072](../../adr/0072-replay-a-plan-in-its-own-versions.md)). A new version when one of them changes on update; missing means version 1 |
| `resourceConfigVersion`, `resourceConfigHistory[]`   | integer, Snapshot[]            | System-maintained immutable versioning of `operationalResources` and `preparationDefinitions` (increments automatically whenever either list changes on update, allowing historical replay via `?resourceConfigVersion=<n>`)                                                                                              |
| `operationalResources[]`                             | OperationalResource[]          | Optional (BCK13.1). Scheduling resources (`ASSEMBLY_EMPLOYEE` with `capacity = 1`, `OVEN` with `capacity >= 1` pizza slots; finishing employees are excluded). Optional `elementId` maps to an existing 3D element in `elements[]` or the placed `assemblyLine` without making the 3D scene an independent authority      |
| `preparationDefinitions[]`                           | PreparationDefinition[]        | Optional (BCK13.2). Preparation steps (`stage`: `ASSEMBLY` or `COOKING`, `durationSeconds` or `null`, `requiredResourceType`, optional `resourceIds`, BOM `componentTypeIds`, and acyclic `dependsOn` precedence IDs)                                                                                                     |
| `preparationRuleVersions[]`                          | PreparationRuleVersion[]       | Optional (BCK13.3). Immutable, strictly increasing versions (`version`, `effectiveFrom`, `sizeRules[]` with `pizzaSizeId`, AI07 `assemblyRule` and `cookingRule`). Each `pizzaSizeId` must have at least one active `BASE_DOUGH` product with `stockUnitsConsumed >= 1`. Historical versions cannot be mutated or deleted. Cooking = `baseDurationSeconds + perDoughUnitSeconds × (doughUnits − 1) + perToppingEntrySeconds × toppingEntries` (AI07: `60/10/5`) |
| `resourceAvailabilityOverrides[]`                    | ResourceAvailabilityOverride[] | Optional (BCK13.4). Immutable audit log of availability changes and blocking intervals (`id`, `resourceId`, `available`, optional `effectiveCapacity`, `reason`, `effectiveAt` and/or `startAt` + `endAt` with `endAt > startAt`, `recordedBy`, `recordedAt`, optional `correlationId`)                                   |

`elements` may be empty. Properties that the schema does not list are not rejected, except in `floor`.

### Textures are mandatory (VIS04, WEB04)

Every object of the scene, the floor included, is drawn with image textures loaded from the URLs of this JSON: a `colorMap` and at least one of `roughnessMap`, `bumpMap` or `normalMap`. A missing material, or one without textures, is refused (`collectRequiredTextureViolations` in `material.domain.js`). No texture is generated in code. The SPA proposes a new configuration with a textured floor. How the viewer loads and applies the textures is in [Textures and Materials (VIS04)](../textures-and-materials/README.md); the assembly line, which follows the same material rules, is in [Assembly Line (VIS03)](../assembly-line/README.md).

### Positions and sizes inside the kitchen (WEB04)

The origin is the centre of the floor (y up). `spatial/bounds.domain.js` refuses:

| Value                                  | Allowed range                                                            |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `position.x` (elements, assembly line) | `-width/2` to `width/2`                                                  |
| `position.z` (elements, assembly line) | `-length/2` to `length/2`                                                |
| `position.y` (elements, assembly line) | `0` to `height`                                                          |
| `scale.x`, `scale.y`, `scale.z`        | at most `width`, `height`, `length` (elements are modelled at unit size) |

The assembly line configuration applies the same rules in its own frame (x from `-width/2` to `width/2`, z from `0` to `length`, y from `0` to `height`).

## Asset references

`modelReference` and the texture maps are self-contained references that the viewer loads directly, without going through the Back-End ([ADR-0026](../../adr/0026-asset-references-strategy.md)). Accepted forms:

| Form                   | Example                                    | Result   |
| ---------------------- | ------------------------------------------ | -------- |
| Absolute `http(s)` URL | `https://cdn.laprizza.pt/models/oven.gltf` | Accepted |
| Root-relative path     | `/textures/red_brick/diffuse.jpg`          | Accepted |
| Bare relative path     | `models/oven.gltf`                         | Rejected |
| Protocol-relative      | `//evil.example/oven.gltf`                 | Rejected |
| Other schemes          | `javascript:...`, `data:...`, `file:...`   | Rejected |

The existence of the referenced file is not checked by the Back-End.

### Walls (VIS04)

The walls were drawn by the viewer as four thin planes around the floor. They are now part of the JSON, so a kitchen can have walls of any thickness and height, inside walls (partitions) and other shapes. The four walls around a 12 x 20 m floor are four segments with their inner faces on the floor edges (centre lines half a thickness outside the floor); the SPA proposes them for a new configuration. Stored configurations got them from the `web06-kitchen-walls` migration (same textures and height as the old walls).

## Example

```json
{
  "dimensions": { "width": 12, "length": 20, "height": 4 },
  "walls": [
    {
      "id": "wall-back",
      "start": { "x": -6.1, "z": -10.1 },
      "end": { "x": 6.1, "z": -10.1 },
      "thickness": 0.2,
      "height": 4,
      "material": {
        "colorMap": "/textures/patterned_brick_wall_03/diffuse.jpg",
        "normalMap": "/textures/patterned_brick_wall_03/normal.jpg"
      }
    },
    {
      "id": "wall-right",
      "start": { "x": 6.1, "z": -10.1 },
      "end": { "x": 6.1, "z": 10.1 },
      "thickness": 0.2,
      "height": 4,
      "material": {
        "colorMap": "/textures/patterned_brick_wall_03/diffuse.jpg",
        "normalMap": "/textures/patterned_brick_wall_03/normal.jpg"
      }
    },
    {
      "id": "wall-front",
      "start": { "x": 6.1, "z": 10.1 },
      "end": { "x": -6.1, "z": 10.1 },
      "thickness": 0.2,
      "height": 4,
      "material": {
        "colorMap": "/textures/patterned_brick_wall_03/diffuse.jpg",
        "normalMap": "/textures/patterned_brick_wall_03/normal.jpg"
      }
    },
    {
      "id": "wall-left",
      "start": { "x": -6.1, "z": 10.1 },
      "end": { "x": -6.1, "z": -10.1 },
      "thickness": 0.2,
      "height": 4,
      "material": {
        "colorMap": "/textures/patterned_brick_wall_03/diffuse.jpg",
        "normalMap": "/textures/patterned_brick_wall_03/normal.jpg"
      }
    }
  ],
  "floor": {
    "material": {
      "colorMap": "/textures/tiled_floor_001/diffuse.jpg",
      "normalMap": "/textures/tiled_floor_001/normal.jpg",
      "roughnessMap": "/textures/tiled_floor_001/rough.jpg",
      "repeat": { "x": 6, "y": 6 }
    }
  },
  "elements": [
    {
      "id": "oven-01",
      "type": "equipment",
      "modelReference": "/assets/models/wood-fired-oven.gltf",
      "position": { "x": 5, "y": 0, "z": -8 },
      "rotation": { "x": 0, "y": 90, "z": 0 },
      "scale": { "x": 1, "y": 1, "z": 1 },
      "material": {
        "colorMap": "/textures/red_brick/diffuse.jpg",
        "normalMap": "/textures/red_brick/normal.jpg"
      }
    }
  ]
}
```

## Validation errors

Invalid content is rejected with `400` and the list of violations in `details`. Each entry starts with the path of the offending property, and all violations found in the same step are reported together.

| Step                       | Example violation                                                                                                                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema                     | `.dimensions.width should be > 0`, `.dimensions.length should be <= 50` (the wording and path form come from Ajv 6)                                                                                                                                                              |
| Duplicate id               | `/elements/1/id duplicate element id 'oven-01'`                                                                                                                                                                                                                                  |
| Walls                      | `/walls/0/height must be at most 3 (the height of the kitchen)`, `/walls/1/end must be different from start (the wall needs a length)`                                                                                                                                           |
| Asset reference            | `/elements/0/modelReference must be an absolute http(s) URL or a root-relative path`                                                                                                                                                                                             |
| Missing textures           | `/elements/0/material is required: every object needs textures (...)`                                                                                                                                                                                                            |
| Outside the kitchen        | `/elements/0/position/x must be between -6 and 6 (inside the kitchen)`                                                                                                                                                                                                           |
| Too large                  | `/elements/0/scale/x must be at most 12 (the size of the kitchen)`                                                                                                                                                                                                               |
| Operational resources      | `/operationalResources/0/capacity must be 1 for ASSEMBLY_EMPLOYEE`, `/operationalResources/0/elementId references unknown 3D element '...'`                                                                                                                                      |
| Preparation rules & cycles | `/preparationDefinitions/0/requiredResourceType missing operational resource of type 'OVEN'`, `/preparationDefinitions/0/dependsOn impossible dependency cycle detected (...)`                                                                                                   |
| Versioned size rules       | `/preparationRuleVersions/1/version must be strictly greater than previous version (1)`, `historical preparation rule version 1 is immutable and cannot be modified`, `/preparationRuleVersions/0/sizeRules/0/pizzaSizeId has no active BASE_DOUGH configuration for size '...'` |
| Availability overrides     | `/resourceAvailabilityOverrides/0/resourceId references unknown operational resource '...'`, `/resourceAvailabilityOverrides/0/endAt must be strictly after startAt`                                                                                                             |

The schema step runs first. If it fails, the domain rules are not evaluated until the structure is correct.

### Errors in the editor (WEB04)

The SPA editor (`shared/json/json-editor.jsx`) shows line numbers. A syntax error is reported with its line and column before any request; each violation of the API is located from its path (`json-locations.js`: `/a/0/b` and Ajv's `.a[0].b` forms; a missing property points to the object that should contain it). The message starts with "Line N" and the line is highlighted in the gutter and behind the text.

## Related

- [UC1 - Create / Import Kitchen Configuration](./create-import-kitchen-configuration.md)
- [UC7 - Record Resource Availability Change](./record-availability-change.md)
- [UC8 - Expose Kitchen Resources, Rules & Availability Constraints to AI](./expose-kitchen-inputs-to-ai.md)
- [README](./README.md)
