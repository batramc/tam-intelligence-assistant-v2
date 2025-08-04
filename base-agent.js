const { InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');

class BaseAgent {
  constructor({ bedrockClient, agentManager, logger, agentName, specialization }) {
    this.bedrockClient = bedrockClient;
    this.agentManager = agentManager;
    this.logger = logger;
    this.agentName = agentName || 'BaseAgent';
    this.specialization = specialization || 'General AWS intelligence';
    this.modelId = process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20241022-v2:0';
    this.mcpClients = {};
    this.isInitialized = false;
  }

  async initialize() {
    this.logger.info(`Initializing ${this.agentName}`);
    
    try {
      // Agent-specific initialization can be overridden
      await this.onInitialize();
      this.isInitialized = true;
      this.logger.info(`${this.agentName} initialized successfully`);
    } catch (error) {
      this.logger.error(`Failed to initialize ${this.agentName}:`, error);
      throw error;
    }
  }

  async onInitialize() {
    // Override in subclasses for specific initialization logic
  }

  setMCPClients(mcpClients) {
    this.mcpClients = mcpClients;
    this.logger.info(`${this.agentName} received MCP clients: ${Object.keys(mcpClients).join(', ')}`);
  }

  async analyze({ accountId, query, context, conversationId }) {
    if (!this.isInitialized) {
      throw new Error(`${this.agentName} is not initialized`);
    }

    // Base implementation - should be overridden in subclasses
    throw new Error(`analyze() method must be implemented in ${this.agentName}`);
  }

  async invokeBedrockModel(prompt, maxTokens = 4000) {
    try {
      const command = new InvokeModelCommand({
        modelId: this.modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify({
          anthropic_version: 'bedrock-2023-05-31',
          max_tokens: maxTokens,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.7
        })
      });

      const response = await this.bedrockClient.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      
      // Try to parse as JSON first, then return as text
      const content = responseBody.content[0].text;
      try {
        return JSON.parse(content);
      } catch {
        return { response: content };
      }

    } catch (error) {
      this.logger.error(`${this.agentName} Bedrock invocation failed:`, error);
      throw error;
    }
  }

  async invokeBedrockModelWithSystemPrompt(systemPrompt, userPrompt, maxTokens = 4000) {
    try {
      const command = new InvokeModelCommand({
        modelId: this.modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify({
          anthropic_version: 'bedrock-2023-05-31',
          max_tokens: maxTokens,
          system: systemPrompt,
          messages: [
            {
              role: 'user',
              content: userPrompt
            }
          ],
          temperature: 0.7
        })
      });

      const response = await this.bedrockClient.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      
      const content = responseBody.content[0].text;
      try {
        return JSON.parse(content);
      } catch {
        return { response: content };
      }

    } catch (error) {
      this.logger.error(`${this.agentName} Bedrock system prompt invocation failed:`, error);
      throw error;
    }
  }

  getSystemPrompt() {
    return `You are ${this.agentName}, an AI agent specializing in ${this.specialization}. 

Your role is to:
1. Analyze AWS account data within your specialization
2. Provide actionable insights and recommendations
3. Identify risks and opportunities
4. Generate structured, JSON-formatted responses
5. Maintain high confidence in your analysis

Always format your responses as valid JSON with relevant data structures for your analysis domain.
Be specific, actionable, and provide concrete recommendations with estimated impact.
Consider both immediate and strategic implications of your findings.
`;
  }

  formatAnalysisResponse({ accountId, analysisData, insights, recommendations, riskFactors, confidence = 0.8 }) {
    return {
      agentName: this.agentName,
      specialization: this.specialization,
      timestamp: new Date().toISOString(),
      accountId,
      analysis: analysisData,
      insights: insights || [],
      recommendations: recommendations || [],
      riskFactors: riskFactors || [],
      confidence,
      metadata: {
        modelUsed: this.modelId,
        processingTime: Date.now()
      }
    };
  }

  async getAccountBasicInfo(accountId) {
    try {
      if (this.mcpClients.knowledgeBase) {
        const accountInfo = await this.mcpClients.knowledgeBase.callTool('getAccountInfo', {
          accountId
        });
        return accountInfo;
      }
    } catch (error) {
      this.logger.warn(`Could not retrieve account info for ${accountId}:`, error.message);
    }

    // Return basic structure if knowledge base unavailable
    return {
      accountId,
      retrievedAt: new Date().toISOString(),
      source: 'fallback'
    };
  }

  async storeInsights(conversationId, insights) {
    try {
      if (this.mcpClients.knowledgeBase) {
        await this.mcpClients.knowledgeBase.callTool('storeInsights', {
          conversationId,
          agentName: this.agentName,
          insights,
          timestamp: new Date().toISOString()
        });
      }
    } catch (error) {
      this.logger.warn(`Could not store insights for conversation ${conversationId}:`, error.message);
    }
  }

  validateInput({ accountId, query }) {
    const errors = [];

    if (!accountId) {
      errors.push('accountId is required');
    } else if (!/^\d{12}$/.test(accountId)) {
      errors.push('accountId must be a 12-digit AWS account ID');
    }

    if (!query) {
      errors.push('query is required');
    } else if (typeof query !== 'string' || query.trim().length === 0) {
      errors.push('query must be a non-empty string');
    }

    if (errors.length > 0) {
      throw new Error(`Input validation failed: ${errors.join(', ')}`);
    }

    return true;
  }

  async cleanup() {
    this.logger.info(`Cleaning up ${this.agentName}`);
    
    try {
      // Agent-specific cleanup
      await this.onCleanup();
      this.isInitialized = false;
      this.logger.info(`${this.agentName} cleanup completed`);
    } catch (error) {
      this.logger.error(`Error during ${this.agentName} cleanup:`, error);
    }
  }

  async onCleanup() {
    // Override in subclasses for specific cleanup logic
  }

  getHealthStatus() {
    return {
      agentName: this.agentName,
      specialization: this.specialization,
      isInitialized: this.isInitialized,
      mcpClientsConnected: Object.keys(this.mcpClients).length,
      lastHealthCheck: new Date().toISOString()
    };
  }

  async performHealthCheck() {
    const status = this.getHealthStatus();
    
    try {
      // Test Bedrock connection
      await this.invokeBedrockModel('Health check test', 100);
      status.bedrockStatus = 'healthy';
    } catch (error) {
      status.bedrockStatus = 'unhealthy';
      status.bedrockError = error.message;
    }

    // Test MCP client connections
    status.mcpStatus = {};
    for (const [name, client] of Object.entries(this.mcpClients)) {
      try {
        status.mcpStatus[name] = await client.getStatus();
      } catch (error) {
        status.mcpStatus[name] = { status: 'unhealthy', error: error.message };
      }
    }

    return status;
  }
}

module.exports = BaseAgent;
