import copy from "@/content/copy.cs.json";

// What a page behind the clinic link shows without the access cookie: nothing about the clinic.
export function Private() {
  return (
    <main>
      <h1>{copy.site.privateTitle}</h1>
      <p>{copy.site.privateText}</p>
    </main>
  );
}
