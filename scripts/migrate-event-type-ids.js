#!/usr/bin/env node
import path from "path";
import { getDataDir } from "../server/utils/dataPaths.js";
import {
  restoreTypeIdBackup,
  runTypeIdMigration,
} from "../server/utils/typeIdMigration.js";

function getArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1) return "";
  return args[idx + 1] || "";
}

function printUsage() {
  console.log(
    [
      "Usage:",
      "  node scripts/migrate-event-type-ids.js migrate [--data-dir <dir>] [--run-id <id>] [--fallback-other]",
      "  node scripts/migrate-event-type-ids.js rollback --backup-dir <dir> [--data-dir <dir>]",
    ].join("\n")
  );
}

const args = process.argv.slice(2);
const command = args[0] || "migrate";
const dataDirArg = getArgValue(args, "--data-dir");
const dataDir = path.resolve(dataDirArg || getDataDir());

try {
  if (command === "migrate") {
    const fallbackToOther = args.includes("--fallback-other");
    const runIdArg = getArgValue(args, "--run-id");
    const runId = runIdArg ? runIdArg.trim() : undefined;

    const result = await runTypeIdMigration({
      dataDir,
      runId,
      fallbackToOther,
    });

    if (result.status === "blocked") {
      console.error("Migration blocked.");
      console.error(`- backupDir: ${result.backupDir}`);
      console.error(`- reportPath: ${result.reportPath}`);
      console.error(`- mismatches: ${result.mismatches.length}`);
      console.error(`- validationErrors: ${result.validationErrors.length}`);
      process.exitCode = 1;
    } else {
      console.log("Migration complete.");
      console.log(`- runId: ${result.runId}`);
      console.log(`- backupDir: ${result.backupDir}`);
      console.log(`- reportPath: ${result.reportPath}`);
      console.log(`- migratedTypeCount: ${result.migratedTypeCount}`);
      console.log(`- migratedEventCount: ${result.migratedEventCount}`);
      console.log(`- mismatches: ${result.mismatches.length}`);
    }
  } else if (command === "rollback") {
    const backupDirArg = getArgValue(args, "--backup-dir");
    if (!backupDirArg) {
      console.error("Missing required --backup-dir for rollback.");
      printUsage();
      process.exitCode = 1;
    } else {
      const backupDir = path.resolve(backupDirArg);
      await restoreTypeIdBackup({ dataDir, backupDir });
      console.log("Rollback complete.");
      console.log(`- restoredFrom: ${backupDir}`);
      console.log(`- dataDir: ${dataDir}`);
    }
  } else {
    console.error(`Unknown command: ${command}`);
    printUsage();
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error?.message || "Migration command failed");
  process.exitCode = 1;
}
