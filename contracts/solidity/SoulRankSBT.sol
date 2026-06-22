// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title SoulRankSBT
/// @notice ERC-721-compatible, non-transferable dynamic identity NFT.
contract SoulRankSBT {
    string public name = "SoulRank Passport";
    string public symbol = "SOULRANK";

    address public owner;
    address public trustedUpdater;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _walletToken;
    mapping(uint256 => string) private _tokenURIs;
    mapping(address => uint16) private _scores;
    mapping(address => bool) public publicDisplayRevoked;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Locked(uint256 indexed tokenId);
    event SoulRankMinted(address indexed wallet, uint256 indexed tokenId, string metadataURI);
    event SoulRankMetadataUpdated(address indexed wallet, uint256 indexed tokenId, uint16 score, string metadataURI);
    event TrustedUpdaterSet(address indexed updater);
    event PublicDisplayRevoked(address indexed wallet, bool revoked);

    error NotAuthorized();
    error InvalidWallet();
    error AlreadyMinted();
    error NotMinted();
    error SoulboundLocked();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotAuthorized();
        _;
    }

    modifier onlyUpdater() {
        if (msg.sender != owner && msg.sender != trustedUpdater) revert NotAuthorized();
        _;
    }

    constructor(address initialUpdater) {
        owner = msg.sender;
        trustedUpdater = initialUpdater == address(0) ? msg.sender : initialUpdater;
    }

    function mintSoulRank(address wallet) external returns (uint256 tokenId) {
        if (wallet == address(0)) revert InvalidWallet();
        if (msg.sender != wallet && msg.sender != owner && msg.sender != trustedUpdater) revert NotAuthorized();
        if (_walletToken[wallet] != 0) revert AlreadyMinted();

        tokenId = _tokenId(wallet);
        _walletToken[wallet] = tokenId;
        _owners[tokenId] = wallet;

        emit Transfer(address(0), wallet, tokenId);
        emit Locked(tokenId);
        emit SoulRankMinted(wallet, tokenId, "");
    }

    function updateMetadata(address wallet, string calldata metadataURI) external onlyUpdater {
        _update(wallet, metadataURI, _scores[wallet]);
    }

    function updateScoreAndMetadata(address wallet, uint16 score, string calldata metadataURI) external onlyUpdater {
        if (score > 1000) revert InvalidWallet();
        _scores[wallet] = score;
        _update(wallet, metadataURI, score);
    }

    function _update(address wallet, string calldata metadataURI, uint16 score) internal {
        uint256 tokenId = _walletToken[wallet];
        if (tokenId == 0) revert NotMinted();
        _tokenURIs[tokenId] = metadataURI;
        emit SoulRankMetadataUpdated(wallet, tokenId, score, metadataURI);
    }

    function revokePublicDisplay(bool revoked) external {
        if (_walletToken[msg.sender] == 0) revert NotMinted();
        publicDisplayRevoked[msg.sender] = revoked;
        emit PublicDisplayRevoked(msg.sender, revoked);
    }

    function setTrustedUpdater(address updater) external onlyOwner {
        if (updater == address(0)) revert InvalidWallet();
        trustedUpdater = updater;
        emit TrustedUpdaterSet(updater);
    }

    function transferOwnership(address nextOwner) external onlyOwner {
        if (nextOwner == address(0)) revert InvalidWallet();
        owner = nextOwner;
    }

    function getTokenId(address wallet) external pure returns (uint256) {
        return _tokenId(wallet);
    }

    function getScore(address wallet) external view returns (uint16) {
        return _scores[wallet];
    }

    function locked(uint256 tokenId) external view returns (bool) {
        if (_owners[tokenId] == address(0)) revert NotMinted();
        return true;
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        if (_owners[tokenId] == address(0)) revert NotMinted();
        return _tokenURIs[tokenId];
    }

    function ownerOf(uint256 tokenId) external view returns (address) {
        address tokenOwner = _owners[tokenId];
        if (tokenOwner == address(0)) revert NotMinted();
        return tokenOwner;
    }

    function balanceOf(address wallet) external view returns (uint256) {
        if (wallet == address(0)) revert InvalidWallet();
        return _walletToken[wallet] == 0 ? 0 : 1;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x80ac58cd || // ERC-721
            interfaceId == 0x5b5e139f || // ERC-721 metadata
            interfaceId == 0xb45a3c0e || // ERC-5192
            interfaceId == 0x01ffc9a7; // ERC-165
    }

    function approve(address, uint256) external pure {
        revert SoulboundLocked();
    }

    function setApprovalForAll(address, bool) external pure {
        revert SoulboundLocked();
    }

    function getApproved(uint256) external pure returns (address) {
        return address(0);
    }

    function isApprovedForAll(address, address) external pure returns (bool) {
        return false;
    }

    function transferFrom(address, address, uint256) external pure {
        revert SoulboundLocked();
    }

    function safeTransferFrom(address, address, uint256) external pure {
        revert SoulboundLocked();
    }

    function safeTransferFrom(address, address, uint256, bytes calldata) external pure {
        revert SoulboundLocked();
    }

    function lockTransfer() external pure {
        revert SoulboundLocked();
    }

    function _tokenId(address wallet) internal pure returns (uint256) {
        return uint256(uint160(wallet));
    }
}
