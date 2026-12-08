import { decodeFunctionData, encodeFunctionResult, parseAbi } from 'viem';

export const aggregateAbi = parseAbi([
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[] results)',
]);

export const isMulticall = call => call?.data?.startsWith('0x82ad56cb');

export function multicallItems(data) {
  return decodeFunctionData({ abi: aggregateAbi, data }).args[0]
    .map(({ target, callData }) => ({ to: target.toLowerCase(), data: callData }));
}

export const multicallResult = result => encodeFunctionResult({ abi: aggregateAbi, functionName: 'aggregate3', result });

export async function mockMulticall(call, read) {
  return multicallResult(await Promise.all(multicallItems(call.data).map(async item => {
    const result = await read(item);
    return { success: Boolean(result), returnData: result ?? '0x' };
  })));
}
