const AgentDataType = {
  init(doc, repo) {
    const chatDocHandle = repo.create({
      messages: [],
      agentDocUrls: []
    });
    doc.chatDocUrl = chatDocHandle.url;
    doc.activeDocUrls = [];
  },
  getTitle(doc) {
    return "Agent";
  },
  setTitle(_doc, _title) {
  }
};
export {
  AgentDataType
};
