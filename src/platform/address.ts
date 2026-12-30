import { Problem } from "./fields";

const PRIVATE_V4: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
];

const toNumber = (address: string) => address.split(".").reduce((total, part) => total * 256 + Number(part), 0);

const isV4 = (address: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(address);

export function isPrivateAddress(address: string): boolean {
  const bare = address.replace(/^\[|\]$/g, "").toLowerCase();
  if (isV4(bare)) {
    return PRIVATE_V4.some(([network, bits]) => {
      const size = 2 ** (32 - bits);
      return Math.floor(toNumber(bare) / size) === Math.floor(toNumber(network) / size);
    });
  }
  return !/^[23][0-9a-f]{3}:/.test(bare) || bare.startsWith("2002:") || bare.startsWith("2001:0:") || bare.startsWith("2001::");
}

export function webAddress(value: string, { privateNetwork = false } = {}): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Problem(400, "Enter a full web address, starting with https://.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Problem(400, "Enter a web address without a user name or password in it.");
  }
  if (privateNetwork) return url;

  const host = url.hostname;
  const isAddress = isV4(host) || host.startsWith("[");
  const isLocalName = !host.includes(".") || /\.(local|localhost|internal|lan|home|arpa)\.?$/.test(host);
  if (isAddress ? isPrivateAddress(host) : isLocalName) throw new Problem(400, "Only public web addresses work here.");
  return url;
}
