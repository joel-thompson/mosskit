export const templateDependencyVersions = {
  root: {
    // Drizzle Kit's legacy loader still requests esbuild 0.18 (GHSA-67mh-4wv8-2f99).
    overrides: { esbuild: "^0.28.2" },
    devDependencies: {
      oxlint: "^1.100.0",
      prettier: "^3.10.3",
      typescript: "^7.1.2"
    }
  },
  frontend: {
    dependencies: {
      "@tanstack/react-query": "^5.109.0",
      "@tanstack/react-router": "^1.172.1",
      react: "^19.3.1",
      "react-dom": "^19.3.1",
      shared: "workspace:*",
      tailwindcss: "^4.3.5",
      zod: "^4.6.7"
    },
    devDependencies: {
      "@tanstack/router-plugin": "^1.170.3",
      "@tailwindcss/vite": "^4.3.5",
      "@testing-library/dom": "^10.4.2",
      "@testing-library/jest-dom": "^8.0.0",
      "@testing-library/react": "^16.3.3",
      "@testing-library/user-event": "^14.6.15",
      "@types/node": "^26.6.12",
      "@types/react": "^19.3.4",
      "@types/react-dom": "^19.3.0",
      "@vitejs/plugin-react": "^6.4.0",
      jsdom: "^31.3.0",
      vite: "^8.4.6",
      vitest: "^5.1.2"
    }
  },
  backend: {
    dependencies: {
      "drizzle-orm": "^0.45.4",
      hono: "^5.0.7",
      postgres: "^4.4.0",
      shared: "workspace:*",
      zod: "^4.6.7"
    },
    devDependencies: {
      "@types/bun": "^1.5.0",
      "drizzle-kit": "^0.31.11",
      vitest: "^5.1.2"
    }
  },
  shared: {
    dependencies: {
      zod: "^4.6.7"
    },
    devDependencies: {
      vitest: "^5.1.2"
    }
  },
  features: {
    auth: {
      frontend: {
        dependencies: {
          "@clerk/react": "^6.22.4"
        }
      },
      backend: {
        dependencies: {
          "@clerk/hono": "^1.0.9"
        }
      }
    },
    shadcn: {
      frontend: {
        dependencies: {
          "class-variance-authority": "^0.7.1",
          clsx: "^2.1.1",
          "tailwind-merge": "^3.7.3"
        }
      }
    }
  }
};

export const databaseDependencyVersions = {
  sqlite: {
    backend: {
      dependencies: {
        "@libsql/client": "^0.18.0"
      },
      devDependencies: {}
    }
  }
};

function sortEntries(record) {
  return Object.fromEntries(Object.entries(record).sort(([left], [right]) => left.localeCompare(right)));
}

export function mergeDependencySet(base = {}, overrides = {}) {
  return sortEntries({
    ...base,
    ...overrides
  });
}

function removeDependencies(dependencies, dependencyNames) {
  const nextDependencies = { ...dependencies };
  for (const dependencyName of dependencyNames) {
    delete nextDependencies[dependencyName];
  }
  return sortEntries(nextDependencies);
}

export function applyTemplateVersions(manifests, featureIds = [], { databaseProvider = "postgres" } = {}) {
  const nextManifests = {
    root: {
      ...manifests.root,
      overrides: mergeDependencySet(manifests.root.overrides, templateDependencyVersions.root.overrides),
      devDependencies: mergeDependencySet(
        manifests.root.devDependencies,
        templateDependencyVersions.root.devDependencies
      )
    },
    frontend: {
      ...manifests.frontend,
      dependencies: mergeDependencySet(
        manifests.frontend.dependencies,
        templateDependencyVersions.frontend.dependencies
      ),
      devDependencies: mergeDependencySet(
        manifests.frontend.devDependencies,
        templateDependencyVersions.frontend.devDependencies
      )
    },
    backend: {
      ...manifests.backend,
      dependencies: mergeDependencySet(
        manifests.backend.dependencies,
        templateDependencyVersions.backend.dependencies
      ),
      devDependencies: mergeDependencySet(
        manifests.backend.devDependencies,
        templateDependencyVersions.backend.devDependencies
      )
    },
    shared: {
      ...manifests.shared,
      dependencies: mergeDependencySet(
        manifests.shared.dependencies,
        templateDependencyVersions.shared.dependencies
      ),
      devDependencies: mergeDependencySet(
        manifests.shared.devDependencies,
        templateDependencyVersions.shared.devDependencies
      )
    }
  };

  if (databaseProvider === "sqlite") {
    nextManifests.backend.dependencies = mergeDependencySet(
      removeDependencies(nextManifests.backend.dependencies, ["postgres"]),
      databaseDependencyVersions.sqlite.backend.dependencies
    );
    nextManifests.backend.devDependencies = mergeDependencySet(
      nextManifests.backend.devDependencies,
      databaseDependencyVersions.sqlite.backend.devDependencies
    );
  }

  if (featureIds.includes("auth")) {
    nextManifests.frontend.dependencies = mergeDependencySet(
      nextManifests.frontend.dependencies,
      templateDependencyVersions.features.auth.frontend.dependencies
    );
    nextManifests.backend.dependencies = mergeDependencySet(
      nextManifests.backend.dependencies,
      templateDependencyVersions.features.auth.backend.dependencies
    );
  }

  if (featureIds.includes("shadcn")) {
    nextManifests.frontend.dependencies = mergeDependencySet(
      nextManifests.frontend.dependencies,
      templateDependencyVersions.features.shadcn.frontend.dependencies
    );
  }

  return nextManifests;
}
