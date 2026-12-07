import { Card, Heading, Stack, Text } from "@sanity/ui";
import { DeploymentStatusBanner } from "./deployment-status-banner";

export function PublishStatusTool() {
  return (
    <Card height="fill" overflow="auto" padding={4}>
      <Stack gap={4}>
        <Heading size={2}>Publish status</Heading>
        <Text muted>
          Follow the current publish and test run. This panel stays available after you close the
          publish dialog or switch tools.
        </Text>
        <DeploymentStatusBanner />
      </Stack>
    </Card>
  );
}
