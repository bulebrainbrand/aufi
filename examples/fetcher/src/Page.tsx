import { defineRenderer } from "aufi";

export const Page = defineRenderer<{ url: string }>(({ url, $Child }) => (
  <>
    <h1>Cool Fetch Page</h1>
    <p>{url}</p>
    <$Child />
  </>
));
