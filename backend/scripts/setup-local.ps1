$ErrorActionPreference = 'Stop'
$folder = Join-Path $PSScriptRoot '..\..\.local-ai'
New-Item -ItemType Directory -Path $folder -Force | Out-Null

function Get-LedgerlyAsset($name, $url, $sha256) {
    $file = Join-Path $folder $name
    if (!(Test-Path -LiteralPath $file)) {
        curl.exe --fail --location --retry 2 --continue-at - --output "$file.part" $url
        if ($LASTEXITCODE -ne 0) { throw "Download failed for $name" }
        if ((Get-FileHash -LiteralPath "$file.part").Hash -ne $sha256) { throw "Invalid download for $name" }
        Move-Item -LiteralPath "$file.part" -Destination $file
    } elseif ((Get-FileHash -LiteralPath $file).Hash -ne $sha256) {
        throw "Unexpected file checksum for $name. Check the file before retrying."
    }
}

Get-LedgerlyAsset 'llama.zip' 'https://github.com/ggml-org/llama.cpp/releases/download/b13870/llama-b13870-bin-win-vulkan-x64.zip' 'ce28eebea560b5de814cd3903dda94706b51c78361637384a6e1835f89f674ff'
if (!(Test-Path (Join-Path $folder 'runtime\llama-server.exe'))) {
    Expand-Archive -LiteralPath (Join-Path $folder 'llama.zip') -DestinationPath (Join-Path $folder 'runtime')
}
Get-LedgerlyAsset 'Qwen3-1.7B-Q8_0.gguf' 'https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf' '061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a'
Write-Output 'Downloads verified. Run npm run ai:start.'
