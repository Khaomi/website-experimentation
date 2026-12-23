import fs from "node:fs/promises";
import path from "node:path";

const API_KEY = process.env["API_KEY"];

if (!API_KEY) {
  console.error("No valid API key supplied");
  process.exit(-1);
}
const args = process.argv.slice(2) ?? [];

if (!args[0]) {
  console.error("Usage: bun publish-neocities.ts <path-to-upload-folder>");
  process.exit(-1);
}

if (
  !(await fs
    .stat(args[0])
    .then((x) => x.isDirectory())
    .catch(() => false))
) {
  console.error("Path supplied is not a folder!");
  process.exit(-1);
}

// Handy wrapper

type NeocityResponse<Response extends object = {}> =
  | {
      result: "error";
      error_type: string;
      message: string;
    }
  | ({
      result: "success";
    } & Response);

const fetchNeocitiesAPI = async (
  path: string,
  method: string,
  body?: URLSearchParams | FormData,
) => {
  return fetch(`https://neocities.org/api/${path}`, {
    method: method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
    },
    body,
  });
};

type NeocityFile = {
  path: string;
  created_at: string;
  updated_at: string;
} & (
  | { is_directory: true }
  | { is_directory: false; size: number; sha1_hash: string }
);

type NeocityListResponse = NeocityResponse<{ files: NeocityFile[] }>;

const listFiles = async (): Promise<NeocityListResponse> => {
  const res = await fetchNeocitiesAPI("list", "GET");
  return (await res.json()) as NeocityListResponse;
};

const deleteFiles = async (
  files: URLSearchParams,
): Promise<NeocityResponse<{ message: string }>> => {
  const res = await fetchNeocitiesAPI("delete", "POST", files);
  return await res.json();
};

const uploadFiles = async (
  files: FormData,
): Promise<NeocityResponse<{ message: string }>> => {
  const res = await fetchNeocitiesAPI("upload", "POST", files);
  return await res.json();
};

const constructFileList = (fileList: string[]) =>
  new URLSearchParams(fileList.map((x) => ["filenames[]", x]));

const hashFile = async (file: string) =>
  Bun.SHA1.hash(await Bun.file(file).arrayBuffer(), "hex");

const recursiveRead = async (file: string) => {
  const files = [];
  const to_read = [file];

  while (to_read.length != 0) {
    const filePath = to_read.shift();
    if (!filePath) continue;
    const dir = await fs.readdir(filePath);
    for (const childFile of dir) {
      const fullPath = path.posix.join(filePath, childFile);
      const info = await fs.stat(fullPath);
      if (info.isDirectory()) to_read.push(fullPath);
      else files.push(fullPath);
    }
  }

  return files.map((x) => path.posix.normalize(x));
};

const existingNeocitiesFiles = await listFiles();

if (existingNeocitiesFiles.result !== "success") {
  console.error(
    "Error while fetching file list",
    "\n",
    existingNeocitiesFiles.message,
  );
  process.exit(-1);
}

const existingNeocitiesFilesPath = existingNeocitiesFiles.files
  .filter((x) => !x.is_directory)
  .map((x) => x.path);
const existingFilePath = await recursiveRead(args[0]);

const filesToDelete = existingNeocitiesFilesPath
  .filter((x) => !existingFilePath.includes(path.posix.join(args[0], x)))
  .filter((x) => x !== "index.html");

if (filesToDelete.length > 0) {
  console.log(
    `Deleting ${filesToDelete.length} files:\n${filesToDelete.join("\n")}`,
  );
  const deleteResponse = await deleteFiles(constructFileList(filesToDelete));
  if (deleteResponse.result === "error") {
    console.error("Error purging old files...", "\n", deleteResponse.message);
    process.exit(-1);
  } else {
    console.log("Successfully purged old files!");
  }
}

const fileList = await Promise.all(
  existingFilePath.map(async (x) => ({
    path: x,
    neo_path: x.split("/").splice(1).join("/"),
    sha1_hash: await hashFile(x),
  })),
);
if (!existingFilePath.includes(path.posix.join(args[0], "index.html")))
  fileList.push({
    path: "index.html",
    neo_path: "index.html",
    sha1_hash: "da39a3ee5e6b4b0d3255bfef95601890afd80709",
  });
const fileToUpload = fileList.filter(
  (x) =>
    existingNeocitiesFiles.files.every((y) => x.neo_path !== y.path) ||
    existingNeocitiesFiles.files.some(
      (y) =>
        y.path == x.neo_path && (y.is_directory || y.sha1_hash !== x.sha1_hash),
    ),
);

if (fileToUpload.length === 0) {
  console.log("No file to upload");
  process.exit(0);
}

console.log(
  "Uploading ${fileToUpload.length} files:",
  "\n",
  fileToUpload.map((x) => x.path).join("\n"),
);

const fileFormData = new FormData();
for (const file of fileToUpload) {
  if (file.sha1_hash === "da39a3ee5e6b4b0d3255bfef95601890afd80709")
    fileFormData.append(file.neo_path, new Blob(), file.neo_path);
  else fileFormData.append(file.neo_path, Bun.file(file.path), file.neo_path);
}
const uploadResult = await uploadFiles(fileFormData);
if (uploadResult.result === "error") {
  console.error("Error uploading files...", "\n", uploadResult.message);
  process.exit(-1);
} else {
  console.log("Successfully uploaded files!");
}
