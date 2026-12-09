#!/usr/bin/env node
/**
 * Deploy a Remotion Lambda function (production cloud rendering).
 *
 * Needs YOUR AWS account + credentials in env:
 *   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION (default us-east-1)
 *
 * Usage:
 *   npm run lambda:deploy
 *
 * Prints the function name + region. Put those two values into your Vercel
 * project env vars as REMOTION_LAMBDA_FUNCTION_NAME / REMOTION_LAMBDA_REGION
 * (plus the AWS keys) and the app's /api/render will use Lambda instead of
 * local Chrome. Never commit AWS keys.
 */
import { deployFunction, getOrCreateBucket } from "@remotion/lambda";

const region = process.env.AWS_REGION || process.env.REMOTION_LAMBDA_REGION || "us-east-1";

if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
  console.error("Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in env first.");
  process.exit(1);
}

console.log(`Region: ${region}`);
console.log("Getting/creating Remotion bucket…");
const { bucketName } = await getOrCreateBucket({ region });
console.log(`Bucket: ${bucketName}`);

console.log("Deploying Lambda function (takes a few minutes on first run)…");
const { functionName } = await deployFunction({
  region,
  timeoutInSeconds: 120,
  memorySizeInMb: 2048,
  diskSizeInMb: 2048,
});

console.log("\nDone. Add these to your Vercel project env vars:");
console.log(`  REMOTION_LAMBDA_FUNCTION_NAME=${functionName}`);
console.log(`  REMOTION_LAMBDA_REGION=${region}`);
console.log("  AWS_ACCESS_KEY_ID=<your key>  (already in your env, do not commit)");
console.log("  AWS_SECRET_ACCESS_KEY=<your secret>  (already in your env, do not commit)");
console.log("\nCost note: Lambda bills per render (memory x time). A 30s 1080x1920");
console.log("render is roughly a few rupees — measure one render before pricing plans.");
