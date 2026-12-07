import { describe, expect, it } from "vitest";
import { levantaClusterLocal } from "./global-setup.js";

// En CI el Postgres es un contenedor de servicio: el setup no debe intentar db/dev/up.sh (rutas de Homebrew, solo macOS).
describe("setup global de las pruebas de db", () => {
  it("levanta el clúster local por defecto", () => {
    expect(levantaClusterLocal({})).toBe(true);
  });

  it("no lo levanta cuando STEP_DB_EXTERNA=1 (Postgres ya provisto, como en CI)", () => {
    expect(levantaClusterLocal({ STEP_DB_EXTERNA: "1" })).toBe(false);
  });
});
